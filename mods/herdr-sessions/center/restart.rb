# Local Herdr terminals only. Invoke with no args for a read-only preview.
require 'json'
require 'open3'
require 'shellwords'
require 'tmpdir'
class Refresh
  HC=(File.executable?(File.expand_path('~/.local/bin/hc')) ? File.expand_path('~/.local/bin/hc') : 'hc')
  LOCAL_ADDRESS=/\At[1-9][0-9bcdfghjkmnpqrstvwxyz]*\z/
  UUID=/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i
  def hc(*args)
    # An inherited sender ID makes hc wrap slash commands in agent message tags.
    out,_,s=Open3.capture3({'HC_TERMINAL_ID'=>nil},HC,*args,'--json')
    raise 'Herdr did not accept the command' unless s.success?
    JSON.parse(out)
  end
  def meta(addr); hc('get',addr); end
  def list; hc('ls').fetch('terminals'); end
  def eligible(t)
    f=t.fetch('foreground',{}) || {}
    a=t.dig('status','app'); s=t.dig('status','state')
    return 'working or waiting' unless %w[idle done].include?(s)
    return 'not a supported agent' unless %w[codex claude-code].include?(a)
    return 'not an interactive shell tab' unless t['state']=='live' && t['labels'].to_h['herdr.tab'] && %w[zsh bash].include?(File.basename(t.fetch('argv',[])[0].to_s))
    shell_args=t['argv'].drop(1)
    if shell_args.any?{|v| v.start_with?('-') && v.include?('c')}
      return 'custom shell wrapper' unless shell_args[0]=='-lic' && shell_args[1]=='"$@"; exec "$0" -li'
    end
    exe=a=='codex' ? 'codex' : 'claude'
    return 'foreground process changed' unless File.basename(f.fetch('argv',[])[0].to_s)==exe && f['pid'].is_a?(Integer) && f['pid']!=t['pid']
    return 'folder unavailable' unless f['cwd'].to_s.start_with?('/') && File.directory?(f['cwd'])
    nil
  end
  def preview
    list.select{|x| %w[codex claude-code].include?(x['agent'])}.map{|x|preview_one(x.fetch('address'))}
  end
  def preview_one(addr)
    return [addr,nil,'remote agent'] if addr.include?('/')
    return [addr,nil,'invalid terminal address'] unless LOCAL_ADDRESS.match?(addr)
    t=meta(addr)
    app=t.dig('status','app')
    return [addr,nil,'not a supported Codex or Claude agent'] unless %w[codex claude-code].include?(app)
    why=eligible(t)
    [addr,why ? nil : t.dig('foreground','pid'),why,[app=='codex' ? 'Codex' : 'Claude',File.basename(t.dig('foreground','cwd').to_s)].join(' · ')]
  rescue StandardError
    [addr,nil,'terminal unavailable']
  end
  def guard(addr,pid,app)
    t=meta(addr)
    raise 'agent status or process changed' if eligible(t) || t.dig('foreground','pid')!=pid || t.dig('status','app')!=app
    t
  end
  def send_agent(addr,pid,app,command)
    t=guard(addr,pid,app)
    # hc also protects unfinished drafts and refuses blocked dialogs.
    args=['send',addr,command];args+=['--if','idle'] if t.dig('status','state')=='idle'
    hc(*args)
  end
  def statefile(addr,pid)
    j=JSON.parse(File.read(File.join(ENV.fetch('CLAUDE_CONFIG_DIR',File.expand_path('~/.claude')),'sessions',"#{pid}.json")))
    j['sessionId'] if j['pid']==pid && j['sessionId'].to_s.match?(/\A#{UUID}\z/)
  rescue Errno::ENOENT,JSON::ParserError
    nil
  end
  def screen(addr);hc('read',addr,'--lines','0')['text'].to_s;end
  def status_panel(text)
    lines=text.lines.map(&:strip).reject(&:empty?)
    start=lines.rindex{|line|line.match?(/\A(?:>_\s*)?Session status(?:\s+v\d[\w.+-]*)?\z/i)}
    return unless start && lines.last.match?(/←\s*\/\s*→\s+tabs\b.*\besc close\z/i)
    return unless lines[start+1].to_s.match?(/\AOverview\s+Configuration\s+Session\z/i)
    lines[(start+2)...-1]
  end
  def panel_id(lines)
    ids=lines.map{|line|line[/\ASession(?: ID)?\s*:\s*(#{UUID})\z/i,1]}.compact.uniq
    ids.one? ? ids.first : nil
  end
  def wait(seconds)
    until_at=Process.clock_gettime(Process::CLOCK_MONOTONIC)+seconds
    loop do
      result=yield;return result if result
      break if Process.clock_gettime(Process::CLOCK_MONOTONIC)>=until_at
      sleep 0.25
    end
    nil
  end
  def panel_key(addr,pid,app,key)
    guard(addr,pid,app)
    return false unless status_panel(screen(addr))
    hc('keys',addr,key)
    true
  end
  def codex_id(addr,pid,app)
    panel=status_panel(screen(addr))
    unless panel
      send_agent(addr,pid,app,'/status')
      panel=wait(5){status_panel(screen(addr))}
      raise 'Codex status panel did not open; agent left running' unless panel
    end
    id=nil
    begin
      # Navigation wraps. Starting on any of the three tabs takes at most two steps.
      3.times do |i|
        id=panel_id(panel)
        return id if id
        break if i==2 || !panel_key(addr,pid,app,'right')
        previous=panel
        panel=wait(3){p=status_panel(screen(addr));p if p && p!=previous}
        break unless panel
      end
      raise 'No session ID on the Codex Session tab; agent left running'
    ensure
      if panel_key(addr,pid,app,'esc')
        raise 'Codex status panel did not close; agent left running' unless wait(3){!status_panel(screen(addr))}
      elsif id
        raise 'Codex status panel changed before restart; agent left running'
      end
    end
  end
  def shell?(t,root)
    return false unless t['pid']==root && t['state']=='live'
    fg=t['foreground'] || {}
    return false if fg['pid'] && fg['pid']!=root
    # Herdr can omit foreground at a shell prompt. Verify the terminal owner in the OS too.
    out,_,s=Open3.capture3('/bin/ps','-p',root.to_s,'-o','pgid=,tpgid=,comm=')
    pg,front,comm=out.strip.split(/\s+/,3)
    s.success? && pg==front && pg.to_i>0 && %w[bash zsh].include?(File.basename(comm.to_s).sub(/\A-/, ''))
  end
  def options(t,exe)
    # Refuse to silently drop custom launch flags.
    f=t.fetch('foreground'); args=f['argv'].drop(1)
    out,_,s=Open3.capture3('/bin/ps','-ww','-p',f['pid'].to_s,'-o','command=')
    actual=Shellwords.split(out.strip)
    if s.success? && File.basename(actual.first.to_s)==exe
      args=actual.drop(1)
    end
    wrapper=t['argv']; launch=wrapper.index(exe)
    args=wrapper.drop(launch+1) if args.empty? && launch
    keep=args.select{|a| a=='--no-daemon' && exe=='codex'}
    rest=args-keep
    unless rest.empty? || (rest.length==2 && rest[0]==(exe=='codex' ? 'resume' : '--resume') && /\A#{UUID}\z/.match?(rest[1]))
      raise 'custom startup arguments; restart manually'
    end
    keep.uniq
  end
  # A label survives the brief interval when the terminal is back at its shell.
  # Progress is best effort: a closed view or a failed label write must not stop a restart.
  def progress(addr,pid,stage)
    value=stage ? "#{(Time.now.to_f*1000).to_i}:#{pid}:#{stage}" : ''
    hc('label',addr,"agent-desk.restart=#{value}")
  rescue StandardError
    nil
  end
  def restart(addr,pid)
    t=meta(addr);app=t.dig('status','app');t=guard(addr,pid,app)
    root=t.fetch('pid');cwd=t.dig('foreground','cwd');exe=app=='codex' ? 'codex' : 'claude'
    keep=options(t,exe)
    id=app=='codex' ? codex_id(addr,pid,app) : statefile(addr,pid)
    raise 'no verified session ID; left open' unless id
    args=[exe,*keep,app=='codex' ? 'resume' : '--resume',id]
    resume=args.join(' ') # All components are fixed tokens or a validated UUID.
    yield 'closing' if block_given?
    send_agent(addr,pid,app,'/exit')
    t=wait(12){q=meta(addr); q if shell?(q,root)}
    raise "shell not ready; resume manually: #{resume}" unless t
    command=resume
    if (t.dig('foreground','cwd') || t['cwd'])!=cwd
      raise "folder unavailable; resume manually: #{resume}" if cwd.match?(/[[:cntrl:]]/) || !File.directory?(cwd)
      command="cd -- #{Shellwords.escape(cwd)} && #{resume}"
    end
    yield 'resuming' if block_given?
    hc('send',addr,command)
    started=wait(8){q=meta(addr);q.dig('status','app')==app && q.dig('foreground','pid') && q.dig('foreground','pid')!=pid}
    raise "launch not confirmed; check pane: #{resume}" unless started
    'reopened'
  end
end
if __FILE__==$0
  r=Refresh.new
  if ARGV.empty?
    puts JSON.generate(r.preview)
  elsif ARGV.first=='--preview-one'
    abort 'Expected one terminal address' unless ARGV.length==2
    puts JSON.generate([r.preview_one(ARGV[1])])
  else
    lock=File.open(File.join(Dir.tmpdir,"herdr-refresh-#{Process.uid}.lock"),File::RDWR|File::CREAT,0600)
    abort 'Another restart is running' unless lock.flock(File::LOCK_EX|File::LOCK_NB)
    touched=[]
    begin
      results=ARGV.map do |token|
        addr,raw=token.split(':',2)
        raise 'invalid selection' unless Refresh::LOCAL_ADDRESS.match?(addr) && /\A[1-9]\d*\z/.match?(raw.to_s)
        pid=raw.to_i
        touched << addr
        begin
          r.progress(addr,pid,'checking')
          result=r.restart(addr,pid){|stage|r.progress(addr,pid,stage)}
          r.progress(addr,pid,'reopened')
          [addr,result]
        rescue => err
          r.progress(addr,pid,'attention')
          [addr,err.message]
        end
      end
      puts JSON.generate(results)
    ensure
      touched.each{|addr|r.progress(addr,nil,nil)}
    end
  end
end
