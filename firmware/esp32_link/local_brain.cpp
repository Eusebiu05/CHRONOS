#include "local_brain.h"

namespace {

const char* const INTENT_NAMES[INTENT_COUNT] = {
    "forward",       "backward",       "strafe_left", "strafe_right",
    "turn_left",     "turn_right",     "stop",        "scene_dacia",
    "scene_medieval", "explain",       "greet",       "unknown",
};

bool containsAny(const String& haystack, const char* const* needles, size_t count) {
  for (size_t i = 0; i < count; ++i) {
    if (haystack.indexOf(needles[i]) >= 0) return true;
  }
  return false;
}

void addAction(BrainReply& reply, uint8_t type, int16_t vx, int16_t vy, int16_t w,
               uint16_t ms, const char* id) {
  if (reply.actionCount >= 3) return;
  BrainAction& action = reply.actions[reply.actionCount++];
  action.type = type;
  action.vx = vx;
  action.vy = vy;
  action.w = w;
  action.ms = ms;
  strncpy(action.id, id, sizeof(action.id) - 1);
  action.id[sizeof(action.id) - 1] = '\0';
}

String daciaFact(const String& hotspot) {
  if (hotspot == "sanctuary") {
    return "Sanctuarul circular era inima sacră a Sarmizegetusei Regia. "
           "Cercurile de stâlpi de andezit și calcar erau orientate după Soare, "
           "iar aici se desfășurau ceremonii ale comunității dacice. Situl face "
           "parte din patrimoniul mondial UNESCO.";
  }
  if (hotspot == "tower") {
    return "Turnurile de veghe vegheau văile din jurul cetății. Zidurile de "
           "piatră și terasele fortificate făceau din Sarmizegetusa Regia una "
           "dintre cele mai greu de cucerit cetăți dacice.";
  }
  if (hotspot == "gate") {
    return "Poarta regală marca intrarea în zona sacră. Drumul urca spre "
           "sanctuare printre ziduri de calcar, iar dacii controlau astfel "
           "accesul la centrul politic și religios al regatului.";
  }
  return "Sarmizegetusa Regia a fost capitala regatului dac, în Munții "
         "Orăștiei. A fost cucerită de armata romană a lui Traian în anul 106 "
         "d.Hr., după două războaie grele. Ruinele sale sunt astăzi monument "
         "UNESCO.";
}

String medievalFact(const String& hotspot) {
  if (hotspot == "black_church") {
    return "Biserica Neagră a fost construită între 1383 și 1477 și este cea "
           "mai mare biserică de tip hallă gotic din sud-estul Europei. Numele "
           "vine de la incendiul din 1689, care a înnegrit zidurile.";
  }
  if (hotspot == "council_square") {
    return "Piața Sfatului era centrul comercial al Brașovului medieval. "
           "Negustorii sași, români și aromâni se întâlneau aici, iar Casa "
           "Sfatului adăpostește astăzi muzeul de istorie al orașului.";
  }
  if (hotspot == "clock_tower") {
    return "Turnul cu ceas supraveghea Piața Sfatului și anunța evenimentele "
           "importante ale orașului. De sub el treceau procesiunile, "
           "negustorii și mesagerii Brașovului medieval.";
  }
  if (hotspot == "catherine_gate") {
    return "Poarta Ecaterinei este singura poartă medievală a Brașovului "
           "păstrată până azi. A fost ridicată în secolul al XVI-lea și "
           "amintește de zidurile care înconjurau orașul.";
  }
  return "Brașovul medieval s-a dezvoltat ca oraș al sașilor, la intersecția "
         "drumurilor comerciale dintre Transilvania, Țara Românească și "
         "Europa Centrală. Biserica Neagră și Piața Sfatului sunt martorii "
         "acelei epoci.";
}

}  // namespace

const char* chronosIntentName(uint8_t intent) {
  return intent < INTENT_COUNT ? INTENT_NAMES[intent] : INTENT_NAMES[INTENT_UNKNOWN];
}

bool chronosIntentFromName(const String& name, uint8_t& intent) {
  for (uint8_t i = 0; i < INTENT_COUNT; ++i) {
    if (name == INTENT_NAMES[i]) {
      intent = i;
      return true;
    }
  }
  return false;
}

String normalizeRomanian(const String& input) {
  String out;
  out.reserve(input.length());
  const uint8_t* p = reinterpret_cast<const uint8_t*>(input.c_str());
  while (*p != 0) {
    const uint8_t c = *p;
    if (c < 0x80) {
      if (c >= 'A' && c <= 'Z') {
        out += static_cast<char>(c - 'A' + 'a');
      } else if ((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')) {
        out += static_cast<char>(c);
      } else {
        out += ' ';
      }
      ++p;
      continue;
    }
    if ((c == 0xC3 || c == 0xC4 || c == 0xC5 || c == 0xC8) && p[1] != 0) {
      const uint8_t d = p[1];
      char replacement = 0;
      if (c == 0xC3 && (d == 0xA2 || d == 0x82)) replacement = 'a';
      else if (c == 0xC3 && (d == 0xAE || d == 0x8E)) replacement = 'i';
      else if (c == 0xC4 && (d == 0x83 || d == 0x82)) replacement = 'a';
      else if (c == 0xC8 && (d == 0x99 || d == 0x98)) replacement = 's';
      else if (c == 0xC8 && (d == 0x9B || d == 0x9A)) replacement = 't';
      else if (c == 0xC5 && (d == 0x9F || d == 0x9E)) replacement = 's';
      else if (c == 0xC5 && (d == 0x9B || d == 0x9A)) replacement = 't';
      out += replacement != 0 ? replacement : ' ';
      p += 2;
      continue;
    }
    ++p;
    while ((*p & 0xC0) == 0x80) ++p;
  }
  out.trim();
  while (out.indexOf("  ") >= 0) out.replace("  ", " ");
  return out;
}

uint8_t localClassify(const String& text) {
  const String t = normalizeRomanian(text);

  static const char* const STOP[] = {"opreste", "stop", "stai", "halt", "frana", "freeze"};
  static const char* const DACIA[] = {"dacia", "sarmizegetusa", "dacilor", "dacii", "dac "};
  static const char* const MEDIEVAL[] = {"brasov", "medieval", "biserica neagra", "evul mediu", "sasilor"};
  static const char* const TURN_LEFT[] = {"intoarce-te la stanga", "roteste la stanga", "vireaza la stanga", "turn left", "rotate left", "fa stanga"};
  static const char* const TURN_RIGHT[] = {"intoarce-te la dreapta", "roteste la dreapta", "vireaza la dreapta", "turn right", "rotate right", "fa dreapta"};
  static const char* const STRAFE_LEFT[] = {"la stanga", "laterala stanga", "gliseaza la stanga", "strafe left", "move left", "deplasare la stanga"};
  static const char* const STRAFE_RIGHT[] = {"la dreapta", "laterala dreapta", "gliseaza la dreapta", "strafe right", "move right", "deplasare la dreapta"};
  static const char* const BACK[] = {"inapoi", "spate", "reculeaza", "back", "reverse"};
  static const char* const FORWARD[] = {"inainte", "in fata", "drept", "avanseaza", "forward", "mergi", "porneste", "go "};
  static const char* const EXPLAIN[] = {"ce este", "ce vad", "explica", "spune-mi", "detalii", "describe", "tell me", "povesteste", "ce se vede"};
  static const char* const GREET[] = {"salut", "buna", "hei", "hello", "hi ", "cine esti", "ce faci"};

  if (containsAny(t, STOP, sizeof(STOP) / sizeof(STOP[0]))) return INTENT_STOP;
  if (containsAny(t, DACIA, sizeof(DACIA) / sizeof(DACIA[0]))) return INTENT_SCENE_DACIA;
  if (containsAny(t, MEDIEVAL, sizeof(MEDIEVAL) / sizeof(MEDIEVAL[0]))) return INTENT_SCENE_MEDIEVAL;
  if (containsAny(t, TURN_LEFT, sizeof(TURN_LEFT) / sizeof(TURN_LEFT[0]))) return INTENT_TURN_LEFT;
  if (containsAny(t, TURN_RIGHT, sizeof(TURN_RIGHT) / sizeof(TURN_RIGHT[0]))) return INTENT_TURN_RIGHT;
  if (containsAny(t, STRAFE_LEFT, sizeof(STRAFE_LEFT) / sizeof(STRAFE_LEFT[0]))) return INTENT_STRAFE_LEFT;
  if (containsAny(t, STRAFE_RIGHT, sizeof(STRAFE_RIGHT) / sizeof(STRAFE_RIGHT[0]))) return INTENT_STRAFE_RIGHT;
  if (containsAny(t, BACK, sizeof(BACK) / sizeof(BACK[0]))) return INTENT_BACKWARD;
  if (containsAny(t, FORWARD, sizeof(FORWARD) / sizeof(FORWARD[0]))) return INTENT_FORWARD;
  if (containsAny(t, EXPLAIN, sizeof(EXPLAIN) / sizeof(EXPLAIN[0]))) return INTENT_EXPLAIN;
  if (containsAny(t, GREET, sizeof(GREET) / sizeof(GREET[0]))) return INTENT_GREET;
  return INTENT_UNKNOWN;
}

BrainReply localBrainAnswer(const String& text, const String& epoch,
                            const String& hotspot, uint8_t intent,
                            bool fromC5, float confidence) {
  BrainReply reply;
  reply.intent = intent;
  reply.fromC5 = fromC5;
  reply.confidence = confidence;
  reply.mood = epoch == "medieval" ? "warm" : "solemn";

  switch (intent) {
    case INTENT_FORWARD:
      reply.spoken = "Pornesc înainte, cu pași mici. Spune „stop” oricând vrei să mă opresc.";
      reply.mood = "curious";
      addAction(reply, BRAIN_MOVE, 620, 0, 0, 900, "");
      break;
    case INTENT_BACKWARD:
      reply.spoken = "Mă retrag încet, ca să nu deranjez nimic din jur.";
      addAction(reply, BRAIN_MOVE, -480, 0, 0, 800, "");
      break;
    case INTENT_STRAFE_LEFT:
      reply.spoken = "Glisez la stânga, ca un călător atent prin piață.";
      addAction(reply, BRAIN_MOVE, 0, -560, 0, 850, "");
      break;
    case INTENT_STRAFE_RIGHT:
      reply.spoken = "Glisez la dreapta, cu grijă.";
      addAction(reply, BRAIN_MOVE, 0, 560, 0, 850, "");
      break;
    case INTENT_TURN_LEFT:
      reply.spoken = "Mă întorc spre stânga și privesc în jur.";
      addAction(reply, BRAIN_MOVE, 0, 0, -620, 750, "");
      break;
    case INTENT_TURN_RIGHT:
      reply.spoken = "Mă întorc spre dreapta, gata să descopăr ce urmează.";
      addAction(reply, BRAIN_MOVE, 0, 0, 620, 750, "");
      break;
    case INTENT_STOP:
      reply.spoken = "M-am oprit. Sunt aici, în siguranță.";
      reply.mood = "calm";
      addAction(reply, BRAIN_STOP, 0, 0, 0, 0, "");
      break;
    case INTENT_SCENE_DACIA:
      reply.spoken = "Deschid Dacia antică. Urcăm spre Sarmizegetusa Regia, "
                     "între munți și sanctuarele de piatră.";
      reply.mood = "solemn";
      addAction(reply, BRAIN_SCENE, 0, 0, 0, 0, "dacia");
      break;
    case INTENT_SCENE_MEDIEVAL:
      reply.spoken = "Bine ai venit în Brașovul medieval. Turnurile, piața și "
                     "Biserica Neagră povestesc despre orașul de acum cinci secole.";
      reply.mood = "warm";
      addAction(reply, BRAIN_SCENE, 0, 0, 0, 0, "medieval");
      break;
    case INTENT_EXPLAIN: {
      const String fact = epoch == "medieval" ? medievalFact(hotspot) : daciaFact(hotspot);
      reply.spoken = fact;
      if (!hotspot.isEmpty()) {
        addAction(reply, BRAIN_HIGHLIGHT, 0, 0, 0, 0, hotspot.c_str());
      }
      break;
    }
    case INTENT_GREET:
      reply.spoken = "Salut! Sunt CHRONOS, ghidul tău prin timp. Alege o epocă "
                     "sau întreabă-mă ce vezi în jur.";
      reply.mood = "playful";
      break;
    default:
      if (epoch == "medieval") {
        reply.spoken = "Nu sunt sigur că am înțeles. Pot să te duc în Piața "
                       "Sfatului, să îți arăt Biserica Neagră sau să mișc robotul. "
                       "Ce alegi?";
      } else {
        reply.spoken = "Nu sunt sigur că am înțeles. Pot să te duc la "
                       "Sarmizegetusa Regia, să îți explic sanctuarul sau să "
                       "mișc robotul. Ce alegi?";
      }
      reply.mood = "curious";
      break;
  }
  return reply;
}
