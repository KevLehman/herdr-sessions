require 'json'
require 'open3'

# Resume in an existing local terminal, never by starting a replacement tab.
module Recovery
  HC = (File.executable?(File.expand_path('~/.local/bin/hc')) ? File.expand_path('~/.local/bin/hc') : 'hc')
  UUID = /\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/i
  def self.hc(*args)
    out, _, ok = Open3.capture3({'HC_TERMINAL_ID'=>nil}, HC, *args, '--json')
    raise 'Herdr did not accept the command' unless ok.success?
    JSON.parse(out)
  end
  def self.id_for(tool, addr, cwd, born, saved=nil)
    if tool == 'claude'
      id = saved.to_s
      dir = cwd.gsub(/[^a-zA-Z0-9]/,'-')
      return id if UUID.match?(id) && File.file?(File.expand_path("~/.claude/projects/#{dir}/#{id}.jsonl"))
    else
      dir = File.expand_path('~/.codex/shell_snapshots')
      ids = Dir.glob("#{dir}/*.sh").map do |path|
        id = File.basename(path).split('.').first
        next unless UUID.match?(id) && File.mtime(path).to_f >= born
        id if File.foreach(path).any? { |line| line.chomp == "export HC_TERMINAL_ID=#{addr}" }
      end.compact.uniq
      id = UUID.match?(saved.to_s) ? saved : (ids.first if ids.size == 1)
      return unless id
      db = File.expand_path('~/.codex/state_5.sqlite')
      out, _, ok = Open3.capture3('/usr/bin/sqlite3','-readonly',db,"SELECT cwd FROM threads WHERE id='#{id}' AND archived=0;")
      return id if ok.success? && out.chomp == cwd
    end
    nil
  end
  def self.shell(t, tab, cwd)
    f = t['foreground'] || {}
    t['state']=='live' && t.dig('labels','herdr.tab')==tab && t['status'].nil? &&
      f['pid'].is_a?(Integer) && f['pid']==t['pid'] && %w[zsh bash].include?(f['name']) && f['cwd']==cwd
  end
  def self.info(row)
    tool,addr,tab,cwd = row.values_at('tool','terminal','id','folder')
    return unless %w[claude codex].include?(tool) && /\At[0-9a-z]+\z/.match?(addr.to_s) && cwd.to_s.start_with?('/')
    t=hc('get',addr)
    return unless t.dig('labels','herdr.tab')==tab
    id=id_for(tool,addr,cwd,t.fetch('created_ms')/1000.0,row['savedId'])
    return unless id
    [id,shell(t,tab,cwd),t]
  end
  def self.list(rows)
    busy=[]; available=[]
    hc('ls').fetch('terminals').each do |terminal|
      tool={'codex'=>'codex','claude-code'=>'claude','claude'=>'claude'}[terminal['agent']]
      next unless tool && terminal['state']=='live' && /\At[0-9a-z]+\z/.match?(terminal['address'])
      live=hc('get',terminal['address'])
      args=live.dig('foreground','argv') || []
      i=args.index(tool=='claude' ? '--resume' : 'resume')
      busy << args[i+1] if i && UUID.match?(args[i+1].to_s)
      dir=live.dig('foreground','cwd')
      pid=live.dig('foreground','pid')
      saved=rows.find{|r| r['terminal']==terminal['address'] && pid && r['pid']==pid}
      busy << id_for(tool,terminal['address'],dir,live.fetch('created_ms')/1000.0,saved && saved['savedId']) if dir
    end
    index_path=File.expand_path('../../../data/herdr-sessions/index.json',__dir__)
    index=File.file?(index_path) ? JSON.parse(File.read(index_path)).fetch('sessions',{}).values : []
    rows.each do |r|
      id,idle,_=info(r)
      next unless id
      unless idle
        busy << id
        next
      end
      saved=index.find{|s|s['id']==id && s['cwd']==r['folder'] && s['agent']==r['tool']}
      title=saved && [saved['title'],saved['short']].find{|x|!x.to_s.empty?}
      if !title && r['tool']=='claude'
        path=File.expand_path("~/.claude/projects/#{r['folder'].gsub(/[^a-zA-Z0-9]/,'-')}/#{id}.jsonl")
        File.foreach(path) do |line|
          next unless line.include?('"type":"user"')
          record=JSON.parse(line)
          content=record.dig('message','content') if record['type']=='user'
          next unless content.is_a?(String) && !content.empty? && !content.start_with?('<')
          title=content
          break
        end
      elsif !title && r['tool']=='codex'
        title,_,_=Open3.capture3('/usr/bin/sqlite3','-readonly',File.expand_path('~/.codex/state_5.sqlite'),"SELECT title FROM threads WHERE id='#{id}';")
      end
      available << r.merge('session'=>id,'title'=>title.to_s.gsub(/\s+/,' ').strip[0,90])
    rescue Errno::ENOENT, JSON::ParserError, RuntimeError, KeyError
      next # A removed or unreachable terminal is not a verified session.
    end
    available.reject{|r|busy.include?(r['session'])}.uniq{|r|r['session']}
  end
  def self.restore(row)
    id,idle,t=info(row)
    raise 'That conversation or pane changed' unless idle && id && id==row['session']
    addr=row.fetch('terminal'); tool=row.fetch('tool')
    prompt=hc('read',addr,'--lines','0')['text'].to_s.lines.map(&:strip).reject(&:empty?).last
    raise 'Shell prompt is not empty' unless ['','❯','➜','$','%','>'].include?(prompt)
    again=hc('get',addr)
    raise 'Pane changed before restore' unless shell(again,row['id'],row['folder']) && again['pid']==t['pid']
    command=tool=='claude' ? 'claude --resume' : 'codex --no-daemon resume'
    hc('send',addr,"#{command} #{id}")
    30.times do
      fg=hc('get',addr)['foreground'] || {}
      args=fg['argv'] || []
      return if fg['pid']!=t['pid'] && args.include?(id) && File.basename(args.first.to_s)==tool
      sleep 0.25
    end
    raise 'Resume was sent; startup not confirmed'
  end
end

if $PROGRAM_NAME == __FILE__
  begin
    mode,json=ARGV
    rows=JSON.parse(json)
    if mode=='list'
      puts JSON.generate(Recovery.list(rows))
    elsif mode=='restore'
      allowed=Recovery.list(rows)
      results=rows.map do |r|
        begin
          raise 'Session is no longer available' unless allowed.any?{|a|a['session']==r['session'] && a['terminal']==r['terminal']}
          Recovery.restore(r)
          {'session'=>r['session'],'ok'=>true}
        rescue StandardError => e
          {'session'=>r['session'],'error'=>e.message}
        end
      end
      puts JSON.generate(results)
    else
      abort 'Unknown action'
    end
  rescue StandardError => e
    warn e.message
    exit 1
  end
end
