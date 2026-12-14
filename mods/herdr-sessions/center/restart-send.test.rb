require 'minitest/autorun'
require_relative 'restart'

class RestartSendTest < Minitest::Test
  def test_restart_commands_are_not_sent_as_agent_messages
    refresh = Refresh.new
    idle = {'status'=>{'state'=>'idle'}}
    old = ENV['HC_TERMINAL_ID']
    ENV['HC_TERMINAL_ID'] = 't1h'
    calls = []
    capture = lambda do |*args|
      env = args.first.is_a?(Hash) ? args.shift : {}
      calls << [env.fetch('HC_TERMINAL_ID', ENV['HC_TERMINAL_ID']), *args]
      ['{}', '', Struct.new(:success?).new(true)]
    end
    Open3.stub(:capture3, capture) do
      refresh.stub(:guard, idle) do
        %w[/status /exit].each { |cmd| refresh.send_agent('t1x',42,'codex',cmd) }
      end
    end
    expected = %w[/status /exit].map { |cmd| [nil, Refresh::HC,'send','t1x',cmd,'--if','idle','--json'] }
    assert_equal expected, calls
  ensure
    ENV['HC_TERMINAL_ID'] = old
  end
end
