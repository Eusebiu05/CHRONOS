"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AtlasMenu } from "./AtlasMenu";
import styles from "./TimeAtlas.module.css";

const destinations = [
  {
    id: "bucovina-medievala",
    year: "1488",
    period: "SECOLELE XV–XVI",
    title: "Bucovina medievală",
    place: "Voroneț, Bucovina",
    image: "/media/voronet-fresce.jpg",
    detail: "O lume scrisă în culoare.",
    description:
      "Fresce care au traversat secole. Mănăstiri care păstrează poveștile Moldovei. Privește mai aproape.",
    count: "2 capitole · 6 repere",
    coordinates: "47°31′ N / 25°52′ E",
  },
  {
    id: "asediul-sucevei",
    year: "1476",
    period: "VARA ANULUI 1476",
    title: "Asediul Sucevei",
    place: "Cetatea de Scaun, Suceava",
    image: "/media/suceava-cetate.jpg",
    detail: "În spatele zidurilor, istoria.",
    description:
      "Intră în cetate și descoperă povestea unei veri decisive pentru Moldova lui Ștefan cel Mare.",
    count: "2 capitole · 3 repere",
    coordinates: "47°38′ N / 26°16′ E",
  },
  {
    id: "bucovina-habsburgica",
    year: "1775",
    period: "1775–1918",
    title: "Bucovina habsburgică",
    place: "Reședința mitropolitană, Cernăuți",
    image: "/media/cernauti-universitate.jpg",
    detail: "La întâlnirea dintre lumi.",
    description:
      "Arhitectură, oameni și idei la granița imperiilor. Descoperă o altă față a Bucovinei.",
    count: "3 capitole · 3 repere",
    coordinates: "48°17′ N / 25°56′ E",
  },
];

export function TimeAtlas() {
  const [selected, setSelected] = useState(0);
  const destination = destinations[selected];
  return (
    <main className={styles.atlas}>
      <header className={styles.header}>
        <Link
          href="/"
          className={styles.logo}
          aria-label="CHRONOS, pagina principală"
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="16"
              cy="16"
              r="14"
              stroke="currentColor"
              strokeWidth="1"
            />
            <path
              d="M22 8a10 10 0 1 0 0 16M16 5v6m0 10v6M5 16h6m10 0h6"
              stroke="currentColor"
              strokeWidth="1"
            />
          </svg>
          CHRONOS
        </Link>
        <nav aria-label="Navigare principală">
          <a href="#colectie">Colecția</a>
          <a href="#descopera">Cum explorezi</a>
        </nav>
        <Link href={`/epoch/${destination.id}`} className={styles.navAction}>
          Intră în experiență <span>↗</span>
        </Link>
        <AtlasMenu destination={destination.id} />
      </header>
      <section className={styles.hero} aria-label="Alege călătoria ta">
        <div className={styles.heroImage} key={destination.image}>
          <Image
            src={destination.image}
            alt={destination.place}
            fill
            priority
            sizes="100vw"
          />
        </div>
        <div className={styles.shade} />
        <div className={styles.heroTop}>
          <span>UN ATLAS VIU AL BUCOVINEI</span>
          <span>EST. 2026 / VOL. 001</span>
        </div>
        <div className={styles.heroContent}>
          <p className={styles.kicker}>
            <span /> PATRIMONIU. POVEȘTI. PERSPECTIVE.
          </p>
          <h1>
            Timpul trece.
            <br />
            <em>Poveștile rămân.</em>
          </h1>
          <p className={styles.intro}>
            O călătorie prin locurile care ne definesc.
            <br />
            Explorează trecutul. Găsește-ți propria poveste.
          </p>
          <Link className={styles.primary} href={`/epoch/${destination.id}`}>
            Explorează {destination.title}
            <span>↗</span>
          </Link>
        </div>
        <div className={styles.timepiece} aria-hidden="true">
          <div className={styles.orbit} />
          <div className={styles.innerOrbit} />
          <span className={styles.dialLabel}>ÎNAPOI ÎN TIMP</span>
          <span className={styles.year}>{destination.year}</span>
          <span className={styles.dialPlace}>{destination.place}</span>
          <span className={styles.dialFoot}>BUCOVINA / ROMÂNIA & UCRAINA</span>
        </div>
        <div className={styles.heroBottom}>
          <span className={styles.coordinates}>
            {destination.coordinates}
            <small>{destination.place}</small>
          </span>
          <div className={styles.selector} aria-label="Epoca prezentată">
            {destinations.map((d, i) => (
              <button
                key={d.id}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                <span className={styles.selectorIndex}>0{i + 1}</span>
                <span>
                  {d.title}
                  <small>{d.period}</small>
                </span>
                <span className={styles.selectorDot} />
              </button>
            ))}
          </div>
          <a
            href="#colectie"
            className={styles.scrollLink}
            aria-label="Descoperă colecția"
          >
            ↓
          </a>
        </div>
      </section>
      <section id="colectie" className={styles.collection}>
        <div className={styles.sectionLabel}>
          <span>01 / COLECȚIA</span>
          <span>TREI PORȚI CĂTRE TRECUT</span>
        </div>
        <div className={styles.collectionHeading}>
          <h2>
            Alege unde
            <br />
            <em>începe povestea.</em>
          </h2>
          <p>
            De la albastrul de Voroneț la zidurile Sucevei.
            <br />
            Trei perspective asupra unui loc cu multe vieți.
          </p>
        </div>
        <div className={styles.cards}>
          {destinations.map((d, i) => (
            <Link href={`/epoch/${d.id}`} className={styles.card} key={d.id}>
              <div className={styles.cardImage}>
                <Image
                  src={d.image}
                  alt={d.place}
                  fill
                  sizes="(max-width: 700px) 150vw, 65vw"
                />
                <span className={styles.imageYear}>{d.year}</span>
                <span className={styles.cardOpen}>
                  Explorează <span>↗</span>
                </span>
              </div>
              <div className={styles.cardTopline}>
                <span>
                  0{i + 1} / {d.period}
                </span>
                <span>↗</span>
              </div>
              <h3>{d.title}</h3>
              <p>{d.description}</p>
              <div className={styles.cardCount}>{d.count}</div>
            </Link>
          ))}
        </div>
      </section>
      <section id="descopera" className={styles.discover}>
        <div className={styles.discoverImage}>
          <Image
            src="/media/sucevita.jpg"
            alt="Mănăstirea Sucevița"
            fill
            sizes="(max-width: 700px) 100vw, 50vw"
          />
          <span>SUCEVIȚA / BUCOVINA</span>
        </div>
        <div className={styles.discoverCopy}>
          <p className={styles.kicker}>02 / DINCOLO DE IMAGINE</p>
          <h2>
            Nu doar privești.
            <br />
            <em>Descoperi.</em>
          </h2>
          <p>
            Fiecare loc are ceva de spus. Tu alegi de unde începe conversația.
          </p>
          <div className={styles.feature}>
            <span>01</span>
            <div>
              <h3>Urmărește povestea</h3>
              <p>
                Capitole scurte, fotografii și lectură vocală, în ritmul tău.
              </p>
            </div>
            <span>↗</span>
          </div>
          <div className={styles.feature}>
            <span>02</span>
            <div>
              <h3>Schimbă perspectiva</h3>
              <p>Găsește reperele pe hartă și explorează un obiect în 3D.</p>
            </div>
            <span>↗</span>
          </div>
          <div className={styles.feature}>
            <span>03</span>
            <div>
              <h3>Lasă curiozitatea să conducă</h3>
              <p>
                Întreabă ghidul și descoperă detalii din documentația
                capitolului.
              </p>
            </div>
            <span>↗</span>
          </div>
          <Link
            className={styles.discoverLink}
            href="/epoch/bucovina-medievala"
          >
            Începe cu Bucovina medievală <span>↗</span>
          </Link>
        </div>
      </section>
      <footer className={styles.footer}>
        <div>
          <span>PĂSTRĂM TRECUTUL. DESCHIDEM PERSPECTIVE.</span>
          <a href="#colectie">Înapoi la colecție ↑</a>
        </div>
        <p className={styles.wordmark} aria-hidden="true">
          CHRONOS
        </p>
        <div>
          <span>25h@USV 2026 · Patrimoniu cultural digital</span>
          <a href="/media/CREDITS.md" target="_blank" rel="noreferrer">
            Fotografii și credite ↗
          </a>
        </div>
      </footer>
    </main>
  );
}
