require 'minitest/autorun'
require 'tmpdir'
require_relative 'search'

module Edits
  def self.transcript(t); t['address']=='t1' ? 'a' : nil; end
  def self.paths(file,folder); [folder+'/src/only.js']; end
end
class SearchTest < Minitest::Test
  def test_session_ownership
    Dir.mktmpdir do |dir|
      t={'address'=>'t1','created_ms'=>1,'state'=>'live','status'=>{'app'=>'codex'},'foreground'=>{'pid'=>5,'cwd'=>dir}}
      owner=Digest::SHA256.hexdigest(['t1','codex',1,5,dir].to_json)
      File.write(dir+'/t1.json',JSON.generate(owner:owner,phase:'ready'))
      result=Search.details([t,t.merge('address'=>'t2')],dir)
      assert_equal({pid:5,review:'ready',files:['src/only.js']},result['t1'])
      assert_equal({pid:5},result['t2'])
      t['created_ms']=2
      refute Search.details([t],dir)['t1'][:review]
      assert_empty Search.details([t.merge('state'=>'exited')],dir)
    end
  end
end
