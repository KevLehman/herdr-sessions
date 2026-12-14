require 'minitest/autorun'
require_relative 'recover'

class RecoveryTest < Minitest::Test
  def test_claude_uses_its_own_verified_session_without_another_mod
    uuid='12345678-1234-1234-1234-123456789012'
    File.stub(:file?,->(path){ path.end_with?("/-repo/#{uuid}.jsonl") }) do
      assert_equal uuid,Recovery.id_for('claude','t7','/repo',0,uuid)
      assert_nil Recovery.id_for('claude','t7','/another',0,uuid)
      assert_nil Recovery.id_for('claude','t7','/repo',0,'../demo')
    end
  end
  def test_only_sends_the_selected_verified_id_into_its_unchanged_shell
    id='12345678-1234-1234-1234-123456789012'
    row={'session'=>id,'tool'=>'codex','terminal'=>'t7','folder'=>'/repo','id'=>'tab'}
    shell={'state'=>'live','pid'=>3,'foreground'=>{'pid'=>3,'name'=>'zsh','cwd'=>'/repo'},'labels'=>{'herdr.tab'=>'tab'}}
    sent=[]
    fake=lambda do |op,*args|
      case op
      when 'read' then {'text'=>"❯\n"}
      when 'get' then sent.empty? ? shell : {'foreground'=>{'pid'=>4,'argv'=>['codex','--no-daemon','resume',id]}}
      when 'send' then sent << args
      end
    end
    Recovery.stub(:hc,fake) do
      Recovery.stub(:info,[nil,true,shell]) { assert_raises(RuntimeError){Recovery.restore(row)} }
      Recovery.stub(:info,[id,false,shell]) { assert_raises(RuntimeError){Recovery.restore(row)} }
      Recovery.stub(:info,[id,true,shell]) do
        assert_raises(RuntimeError){Recovery.restore(row.merge('session'=>'another'))}
        assert_empty sent
        Recovery.restore(row)
      end
    end
    assert_equal [['t7',"codex --no-daemon resume #{id}"]],sent
  end
end
