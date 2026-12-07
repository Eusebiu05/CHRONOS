#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>

namespace chronos {
enum Kind { Invalid, Move, Stop, Ping };
struct Command { Kind kind; int left; int right; };
inline bool speed(const char*& p, int& out) {
  bool neg = *p == '-';
  if (neg) ++p;
  if (*p < '0' || *p > '9') return false;
  unsigned n = 0;
  unsigned digits = 0;
  while (*p >= '0' && *p <= '9') {
    if (++digits > 3) return false;
    n = n * 10 + unsigned(*p++ - '0');
    if (n > 100) return false;
  }
  out = neg ? -int(n) : int(n);
  return true;
}
inline Command parse(const char* line) {
  Command c = {Invalid, 0, 0};
  if (!strcmp(line, "STOP")) { c.kind = Stop; return c; }
  if (!strcmp(line, "PING")) { c.kind = Ping; return c; }
  if (strncmp(line, "MOVE,", 5)) return c;
  const char* p = line + 5;
  if (!speed(p, c.left) || *p++ != ',' || !speed(p, c.right) || *p) return c;
  c.kind = Move;
  return c;
}
// Returns 1 for a complete line, -1 for a rejected frame, 0 otherwise.
// A malformed frame is discarded through newline, never executed as a suffix.
struct Line {
  char text[48];
  size_t used = 0;
  bool discard = false;
  bool cr = false;
  int feed(char ch) {
    if (ch == '\n') {
      int result = discard ? -1 : (used ? 1 : 0);
      text[used] = 0; used = 0; discard = false; cr = false;
      return result;
    }
    if (discard) return 0;
    if (ch == '\r' && !cr) { cr = true; return 0; }
    if (cr || ch < 32 || ch > 126 || used >= sizeof(text) - 1) {
      discard = true; return 0;
    }
    text[used++] = ch;
    return 0;
  }
};
struct Lease {
  bool active = false;
  uint32_t since = 0;
  void move(uint32_t now, int left, int right) { active = left || right; since = now; }
  void stop() { active = false; }
  bool expired(uint32_t now) const { return active && uint32_t(now - since) >= 1500; }
};
}
