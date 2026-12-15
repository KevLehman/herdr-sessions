require 'json'
require 'digest'

# Reuse Collab's transcript matching. Never attribute checkout-wide edits to one agent.
module Search
  def self.details(terminals,dir)
    terminals.each_with_object({}) do |t,out|
      addr=t['address']
      next unless t['state']=='live' && /\At[1-9][0-9bcdfghjkmnpqrstvwxyz]*\z/.match?(addr.to_s)
      app=t.dig('status','app')
      pid,folder=t.fetch('foreground',{}).values_at('pid','cwd')
      next unless %w[codex claude-code].include?(app) && pid.is_a?(Integer) && folder.to_s.start_with?('/')
      row=out[addr]={pid:pid}
      path=File.join(dir,addr+'.json')
      if File.file?(path)
        job=JSON.parse(File.read(path))
        owner=Digest::SHA256.hexdigest([addr,app,t['created_ms'],pid,folder].to_json)
        if job['owner']==owner && %w[running question answer ready].include?(job['phase']) &&
            (job['phase']!='running' || Time.now.to_i-job['at'].to_i<600)
          row[:review]=job['phase']
        end
      end
      file=Edits.transcript(t)
      row[:files]=Edits.paths(file,folder).map{|p|p.delete_prefix(folder+'/')} if file
    rescue SystemCallError, JSON::ParserError, NoMethodError, TypeError, ArgumentError
      next
    end
  end
end

if __FILE__==$0
  scanner=File.expand_path('../../herdr-collab/conflicts/scan.rb',__dir__)
  if File.file?(scanner)
    require scanner
    puts JSON.generate(Search.details(Edits.terminals,File.expand_path('../../../data/herdr-collab',__dir__)))
  else
    puts '{}'
  end
end
