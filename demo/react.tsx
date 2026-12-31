import { useState } from "react";
import { createRoot } from "react-dom/client";
import { spring } from "../src/index.ts";
import { LayoutGroup, m, Presence } from "../src/react.ts";

const soft = spring({ duration: 0.7, bounce: 0.18 });
const TABS = ["Günlük", "Listeler", "İncelemeler ve yorumlar"];
const PAGES = ["Bir film günlüğü.", "Sıraladığın listeler.", "Yazdıkların ve gelen yanıtlar."];

function App() {
  const [rows, setRows] = useState([1, 2, 3, 4]);
  const [next, setNext] = useState(5);
  const [tab, setTab] = useState(0);

  return (
    <main>
      <h2>Liste: ekle, karıştır, bir satıra tıklayıp sil</h2>
      <button
        onClick={() => {
          setRows([next, ...rows]);
          setNext(next + 1);
        }}
      >
        Ekle
      </button>{" "}
      <button onClick={() => setRows([...rows].sort(() => Math.random() - 0.5))}>Karıştır</button>
      <ul>
        <Presence mode="popLayout" initial={false}>
          {rows.map((row) => (
            <m.li
              key={row}
              layout
              enter={{ opacity: 0, x: -16, blur: 8 }}
              exit={{ opacity: 0, x: 40, blur: 8 }}
              press={{ scale: 0.98 }}
              timing={soft}
              onClick={() => setRows(rows.filter((each) => each !== row))}
            >
              Satır {row}
            </m.li>
          ))}
        </Presence>
      </ul>

      <h2>Sekmeler: paylaşılan çizgi ve sırayla geçiş</h2>
      <LayoutGroup timing={soft}>
        <nav>
          {TABS.map((name, index) => (
            <button key={name} onClick={() => setTab(index)}>
              {name}
              {tab === index && <m.span layout="line" timing={soft} />}
            </button>
          ))}
        </nav>
      </LayoutGroup>
      <Presence mode="wait" initial={false}>
        <m.div
          key={tab}
          className="panel"
          enter={{ opacity: 0, y: 8, blur: 8 }}
          exit={{ opacity: 0, y: -8, blur: 8 }}
          timing={{ duration: 0.4 }}
        >
          {PAGES[tab]}
        </m.div>
      </Presence>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
