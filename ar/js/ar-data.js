// AR-specific copy and hotspot anchors. The models are stylised museum
// dioramas, not survey-grade reconstructions; labels say so in the UI.

export const AR_EPOCHS = {
  dacia: {
    id: "dacia",
    label: "Dacia Antică",
    place: "Sarmizegetusa Regia",
    accent: "#d8a64a",
    subtitle: "Sanctuarul circular, turnurile și poarta regală.",
    scaleLabel: "machetă stilizată",
    startView: { position: [0.38, 0.31, 0.49], target: [0, 0.06, 0] },
    hotspots: {
      sanctuary: {
        id: "sanctuary",
        label: "Sanctuarul circular",
        position: [0, 0.15, 0],
        fact:
          "Sanctuarul circular era inima sacră a Sarmizegetusei Regia. " +
          "Cercurile de stâlpi de andezit și calcar erau orientate după Soare, " +
          "iar aici se desfășurau ceremonii ale comunității dacice.",
        source: {
          label: "UNESCO — Sarmizegetusa Regia",
          url: "https://whc.unesco.org/en/list/906/",
        },
      },
      tower: {
        id: "tower",
        label: "Turnul de veghe",
        position: [-0.155, 0.135, -0.1],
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
        position: [0.115, 0.125, 0.105],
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
    accent: "#7fc7c2",
    subtitle: "Biserica Neagră, turnul cu ceas și piața negustorilor.",
    scaleLabel: "machetă stilizată",
    startView: { position: [0.38, 0.3, 0.49], target: [0, 0.08, 0] },
    hotspots: {
      black_church: {
        id: "black_church",
        label: "Biserica Neagră",
        position: [-0.055, 0.2, -0.06],
        fact:
          "Biserica Neagră a fost construită între 1383 și 1477 și este cea " +
          "mai mare biserică de tip hallă gotic din sud-estul Europei. Numele " +
          "vine de la incendiul din 1689, care a înnegrit zidurile.",
        source: {
          label: "Wikipedia — Black Church",
          url: "https://en.wikipedia.org/wiki/Black_Church",
        },
      },
      clock_tower: {
        id: "clock_tower",
        label: "Turnul cu ceas",
        position: [0.1, 0.175, -0.025],
        fact:
          "Turnul cu ceas supraveghea Piața Sfatului și anunța evenimentele " +
          "importante ale orașului. De sub el treceau procesiunile, negustorii " +
          "și mesagerii Brașovului medieval.",
        source: {
          label: "Wikipedia — Brașov",
          url: "https://en.wikipedia.org/wiki/Bra%C8%99ov",
        },
      },
      council_square: {
        id: "council_square",
        label: "Piața Sfatului",
        position: [0.025, 0.08, 0.105],
        fact:
          "Piața Sfatului era centrul comercial al Brașovului medieval. " +
          "Negustorii sași, români și aromâni se întâlneau aici, iar Casa " +
          "Sfatului adăpostește astăzi muzeul de istorie al orașului.",
        source: {
          label: "Wikipedia — Brașov",
          url: "https://en.wikipedia.org/wiki/Bra%C8%99ov",
        },
      },
    },
  },
};
