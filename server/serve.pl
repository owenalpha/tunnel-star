#!/usr/bin/perl
# Serves the game to this computer only and opens it in a browser.
# Uses only what macOS and Linux already have.
#   perl server/serve.pl [--port 4747] [--no-open]
use strict; use warnings;
use IO::Socket::INET; use File::Basename; use Cwd 'abs_path';
my ($port, $open) = (4747, 1);
while (@ARGV) { my $a = shift; if ($a eq '--port') { $port = int shift } elsif ($a eq '--no-open') { $open = 0 } else { die "Unknown option $a\n" } }
my $root = abs_path(dirname(abs_path($0)) . '/../tunnel-game');
die "The tunnel-game folder is missing. Unpack the whole ZIP file and try again.\n" unless $root && -f "$root/index.html";
my $url = "http://localhost:$port/";
my %types = (html => 'text/html; charset=utf-8', js => 'text/javascript; charset=utf-8', mjs => 'text/javascript; charset=utf-8',
  css => 'text/css; charset=utf-8', json => 'application/json; charset=utf-8', txt => 'text/plain; charset=utf-8',
  wasm => 'application/wasm', mp3 => 'audio/mpeg', woff2 => 'font/woff2', png => 'image/png', svg => 'image/svg+xml');

sub open_game {
  return unless $open;
  if ($^O eq 'darwin') {   # Chrome if it is there, because the body tracking is tested there
    system("open -a 'Google Chrome' '$url' 2>/dev/null") == 0 or system('open', $url);
  } else {
    for my $b (qw(google-chrome chromium chromium-browser xdg-open)) {
      next unless grep { -x "$_/$b" } split /:/, $ENV{PATH} || '';
      my $kid = fork; next unless defined $kid;
      if (!$kid) { open STDOUT, '>', '/dev/null'; open STDERR, '>', '/dev/null'; exec $b, $url or exit 1 }
      return;
    }
    print "  Open $url in Chrome.\n";
  }
}

my $server = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => $port, Listen => 50, ReuseAddr => 1);
if (!$server) {
  my $why = "$!"; my $page = '';
  if (my $s = IO::Socket::INET->new(PeerAddr => '127.0.0.1', PeerPort => $port, Timeout => 3)) {
    print $s "GET / HTTP/1.0\r\nHost: localhost\r\n\r\n";
    local $SIG{ALRM} = sub { die }; eval { alarm 3; local $/; $page = <$s> // ''; alarm 0 };
  }
  if ($page =~ m{<title>Tunnel (star|bounce)</title>}i) { print "The game is already running. Opening it.\n"; open_game(); exit 0 }
  print "The game could not start on port $port: $why\nAnother program may be using that port. Close it and try again.\n"; exit 1;
}

$SIG{CHLD} = 'IGNORE'; $SIG{PIPE} = 'IGNORE'; $| = 1;
print "\n  Tunnel Star is running at $url\n  Keep this window open while you play. Close it when you are done.\n\n";
open_game();
while (1) {
  my $c = $server->accept or next;
  my $kid = fork;
  if ($kid) { close $c; next }
  if (!defined $kid) { close $c; next }
  close $server; $SIG{ALRM} = sub { exit }; alarm 60;
  my $line = <$c> // ''; while (defined(my $h = <$c>)) { last if $h =~ /^\r?\n$/ }
  my ($method, $path) = $line =~ m{^(GET|HEAD) /([^ ?#]*)\S* HTTP} or do { print $c "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"; exit };
  $path =~ s/%([0-9A-Fa-f]{2})/chr hex $1/ge; $path = 'index.html' if $path eq '';
  my $file = $path =~ /\0/ ? undef : abs_path("$root/$path");
  if ($file && index($file, "$root/") == 0 && -f $file && open(my $f, '<:raw', $file)) {
    my ($ext) = $file =~ /\.([^.\/]+)$/; my $type = $types{lc($ext // '')} || 'application/octet-stream';
    binmode $c;
    print $c "HTTP/1.1 200 OK\r\nContent-Type: $type\r\nContent-Length: " . (-s $f) . "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
    if ($method eq 'GET') { my $part; while (read $f, $part, 65536) { print $c $part or last } }
  } else { print $c "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n" }
  close $c; exit;
}
