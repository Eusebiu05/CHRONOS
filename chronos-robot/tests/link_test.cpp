#include <cassert>
#include <iostream>
#include "../firmware/libraries/ChronosLink/src/ChronosLink.h"
using namespace chronos;
int main() {
  auto c = parse("MOVE,-100,100"); assert(c.kind == Move && c.left == -100 && c.right == 100);
  for (const char* s : {"MOVE,101,0", "MOVE,0,-101", "MOVE,,1", "MOVE,1", "MOVE,1,2junk", "MOVE,1,2,3", "MOVE,9999999999,0", "move,1,1", "PING extra"}) assert(parse(s).kind == Invalid);
  assert(parse("STOP").kind == Stop); assert(parse("PING").kind == Ping);
  Line line; for (char ch : std::string("MOVE,4,5\r\n")) { int r=line.feed(ch); if (r) assert(r==1 && parse(line.text).kind==Move); }
  for(int i=0;i<80;i++) assert(line.feed('x')==0);
  for(char ch:std::string("STOP")) assert(line.feed(ch)==0);
  assert(line.feed('\n')==-1);
  for(char ch:std::string("PING")) assert(line.feed(ch)==0);
  assert(line.feed('\n')==1 && parse(line.text).kind==Ping);
  line.feed('M');line.feed(0);assert(line.feed('\n')==-1);
  Lease lease; lease.move(100,50,50);assert(!lease.expired(1599));assert(lease.expired(1600));
  lease.stop();assert(!lease.expired(2000));lease.move(UINT32_MAX-100,1,1);assert(lease.expired(1399));
  lease.move(0,0,0);assert(!lease.expired(9999));
  std::cout << "Protocol, framing and watchdog tests passed\n";
}
