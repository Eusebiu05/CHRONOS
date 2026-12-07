export const EPOCHS = {
  dacia: {
    id: "dacia",
    label: "Dacia Antică",
    place: "Sarmizegetusa Regia",
    year: "106 î.Hr. — 106 d.Hr.",
    accent: "#d8a64a",
    tagline: "Capitala dacilor, între munți și sanctuare de piatră.",
    description:
      "Sarmizegetusa Regia a fost centrul politic și religios al regatului dac. " +
      "Sanctuarele circulare, zidurile de calcar și turnurile de veghe privesc " +
      "spre văile Munților Orăștiei.",
    defaultView: { position: [18, 11, 20], target: [0, 3, 0] },
    prompts: [
      "Ce este sanctuarul circular?",
      "Cine a fost Decebal?",
      "Arată-mi turnul de veghe",
      "Mergi înainte",
    ],
    hotspots: {
      sanctuary: {
        id: "sanctuary",
        label: "Sanctuarul circular",
        position: [0, 4.2, 0],
        camera: [12, 8, 14],
        target: [0, 2.4, 0],
        short: "Cercul sacru al Daciei",
        fact:
          "Sanctuarul circular era inima sacră a Sarmizegetusei Regia. " +
          "Cercurile de stâlpi de andezit și calcar erau orientate după Soare, " +
          "iar aici se desfășurau ceremonii ale comunității dacice. Situl face " +
          "parte din patrimoniul mondial UNESCO.",
        source: {
          label: "UNESCO — Sarmizegetusa Regia",
          url: "https://whc.unesco.org/en/list/906/",
        },
      },
      tower: {
        id: "tower",
        label: "Turnul de veghe",
        position: [-12, 6.5, -8],
        camera: [-4, 8, 0],
        target: [-12, 4.5, -8],
        short: "Ochii cetății",
        fact:
          "Turnurile de veghe supravegheau văile și drumurile din jurul cetății. " +
          "Zidurile de piatră și terasele fortificate făceau din Sarmizegetusa " +
          "Regia una dintre cele mai greu de cucerit cetăți dacice.",
        source: {
          label: "Britannica — Dacia",
          url: "https://www.britannica.com/place/Dacia",
        },
      },
      gate: {
        id: "gate",
        label: "Poarta regală",
        position: [9, 4.6, 8],
        camera: [16, 6, 16],
        target: [9, 3, 8],
        short: "Intrarea în zona sacră",
        fact:
          "Poarta regală marca intrarea în zona sacră. Drumul urca spre " +
          "sanctuare printre ziduri de calcar, iar dacii controlau astfel " +
          "accesul la centrul politic și religios al regatului.",
        source: {
          label: "UNESCO — Sarmizegetusa Regia",
          url: "https://whc.unesco.org/en/list/906/",
        },
      },
    },
  },

  medieval: {
    id: "medieval",
    label: "Brașov Medieval",
    place: "Piața Sfatului",
    year: "sec. XIV — XVI",
    accent: "#7fc7c2",
    tagline: "Un oraș de negustori, turnuri și biserici gotice.",
    description:
      "Brașovul medieval s-a dezvoltat la intersecția drumurilor comerciale " +
      "dintre Transilvania, Țara Românească și Europa Centrală. Sașii au " +
      "ridicat ziduri, turnuri și Biserica Neagră.",
    defaultView: { position: [20, 12, 24], target: [0, 5, 0] },
    prompts: [
      "De ce se numește Biserica Neagră?",
      "Ce se întâmpla în Piața Sfatului?",
      "Arată-mi turnul cu ceas",
      "Întoarce-te la dreapta",
    ],
    hotspots: {
      black_church: {
        id: "black_church",
        label: "Biserica Neagră",
        position: [-6, 14, -12],
        camera: [10, 10, 8],
        target: [-6, 8, -12],
        short: "Cea mai mare biserică hallă gotică",
        fact:
          "Biserica Neagră a fost construită între 1383 și 1477 și este cea " +
          "mai mare biserică de tip hallă gotic din sud-estul Europei. Numele " +
          "vine de la incendiul din 1689, care a înnegrit zidurile.",
        source: {
          label: "Wikipedia — Black Church",
          url: "https://en.wikipedia.org/wiki/Black_Church",
        },
      },
      council_square: {
        id: "council_square",
        label: "Piața Sfatului",
        position: [2, 4.5, 3],
        camera: [14, 8, 16],
        target: [2, 2, 3],
        short: "Centrul comercial al orașului",
        fact:
          "Piața Sfatului era centrul comercial al Brașovului medieval. " +
          "Negustorii sași, români și aromâni se întâlneau aici, iar Casa " +
          "Sfatului adăpostește astăzi muzeul de istorie al orașului.",
        source: {
          label: "Wikipedia — Brașov",
          url: "https://en.wikipedia.org/wiki/Bra%C8%99ov",
        },
      },
      clock_tower: {
        id: "clock_tower",
        label: "Turnul cu ceas",
        position: [10, 12, -6],
        camera: [20, 11, 6],
        target: [10, 9, -6],
        short: "Paznicul timpului",
        fact:
          "Turnul cu ceas supraveghea Piața Sfatului și anunța evenimentele " +
          "importante ale orașului. De sub el treceau procesiunile, negustorii " +
          "și mesagerii Brașovului medieval.",
        source: {
          label: "Wikipedia — Brașov",
          url: "https://en.wikipedia.org/wiki/Bra%C8%99ov",
        },
      },
      catherine_gate: {
        id: "catherine_gate",
        label: "Poarta Ecaterinei",
        position: [-9, 5.2, 7],
        camera: [-2, 7, 16],
        target: [-9, 3.5, 7],
        short: "Singura poartă medievală păstrată",
        fact:
          "Poarta Ecaterinei este singura poartă medievală a Brașovului " +
          "păstrată până azi. A fost ridicată în secolul al XVI-lea și " +
          "amintește de zidurile care înconjurau orașul.",
        source: {
          label: "Wikipedia — Brașov",
          url: "https://en.wikipedia.org/wiki/Bra%C8%99ov",
        },
      },
    },
  },
};

export const DEMO_SCRIPT = [
  { type: "scene", id: "dacia", delay: 800 },
  { type: "say", text: "Bine ai venit în Dacia antică. Sunt CHRONOS, ghidul tău prin timp." },
  { type: "ask", text: "Ce este sanctuarul circular?", delay: 1200 },
  { type: "wait", delay: 7000 },
  { type: "ask", text: "Mergi înainte", delay: 800 },
  { type: "wait", delay: 3500 },
  { type: "ask", text: "Du-mă în Brașovul medieval", delay: 1200 },
  { type: "wait", delay: 8000 },
  { type: "ask", text: "De ce se numește Biserica Neagră?", delay: 1000 },
  { type: "wait", delay: 7000 },
  { type: "ask", text: "Întoarce-te la dreapta", delay: 800 },
  { type: "wait", delay: 3000 },
  { type: "say", text: "Călătoria se termină aici. Patrimoniul rămâne o poveste vie." },
];
