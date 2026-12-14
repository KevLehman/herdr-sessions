require 'minitest/autorun'
require 'fileutils'
require_relative 'restart'

class ReopenAddressTest < Minitest::Test
  def test_preview_accepts_local_herdr_ids
    r = Refresh.new
    data = {'status'=>{'app'=>'codex','state'=>'working'}}
    r.stub(:meta, data) do
      %w[t9 t10 t1g t1h t1n t1s t1t t1v t1w t9zz].each do |addr|
        assert_equal 'working or waiting', r.preview_one(addr)[2], addr
      end
      %w[t t0 t1a t1l t1G t7:2].each do |addr|
        assert_equal 'invalid terminal address', r.preview_one(addr)[2], addr
      end
      assert_equal 'remote agent', r.preview_one('host/t1g')[2]
    end
  end

  def test_reopen_selection_accepts_letters_but_still_checks_process_and_pid
    Dir.mktmpdir do |dir|
      bin = File.join(dir,'.local/bin')
      FileUtils.mkdir_p(bin)
      fake = File.join(bin,'hc')
      File.write(fake, %Q!#\!/bin/sh\ncase "$1" in get|label) echo '{}';; *) exit 1;; esac\n!)
      File.chmod(0700,fake)
      run = ->(token){ Open3.capture3({'HOME'=>dir,'TMPDIR'=>dir}, RbConfig.ruby, File.join(__dir__,'restart.rb'),token) }
      out,err,status = run.call('t1g:42')
      assert status.success?, err
      assert_equal [['t1g','agent status or process changed']], JSON.parse(out)
      %w[t1g:0 t1g:x host/t1g:42].each do |token|
        _,err,status = run.call(token)
        refute status.success?
        assert_includes err,'invalid selection'
      end
    end
  end
end
