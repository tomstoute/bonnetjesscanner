import { useState, useCallback } from "react";

const RECEIPT_PROMPT = `Je bent een bonnetje-uitlezer. Bekijk dit bonnetje zorgvuldig.
Geef ALLEEN een JSON-antwoord in dit formaat (geen tekst eromheen):
{"totaal": "12.50", "valuta": "EUR", "winkel": "Naam winkel of onbekend", "datum": "DD-MM-YYYY of onbekend"}
Het totaalbedrag is het eindtotaal dat betaald is (inclusief BTW). Gebruik een punt als decimaalscheiding.`;

const STORE_CONFIG = {
  "albert heijn": { bg: "#007BC7", text: "#fff", short: "AH" },
  "ah": { bg: "#007BC7", text: "#fff", short: "AH" },
  "jumbo": { bg: "#FFC800", text: "#1A1A1A", short: "JU" },
  "lidl": { bg: "#0050AA", text: "#FFD700", short: "LI" },
  "dirk": { bg: "#E30613", text: "#fff", short: "DI" },
  "dirk van den broek": { bg: "#E30613", text: "#fff", short: "DI" },
  "plus": { bg: "#E31E25", text: "#fff", short: "PL" },
  "aldi": { bg: "#1D5AA0", text: "#fff", short: "AL" },
  "action": { bg: "#E30613", text: "#fff", short: "AC" },
  "dekamarkt": { bg: "#00843D", text: "#fff", short: "DK" },
};

function getStoreConfig(name) {
  if (!name) return null;
  const lower = name.toLowerCase();
  for (const [key, val] of Object.entries(STORE_CONFIG)) {
    if (lower.includes(key)) return val;
  }
  return null;
}

async function analyzeReceipt(base64Data, mediaType) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: base64Data } },
          { type: "text", text: RECEIPT_PROMPT }
        ]
      }]
    })
  });
  const data = await response.json();
  const text = data.content?.find(b => b.type === "text")?.text || "";
  try {
    const clean = text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return { totaal: "?", valuta: "EUR", winkel: "Onbekend", datum: "onbekend" };
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getMimeType(file) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop().toLowerCase();
  return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" }[ext] || "image/jpeg";
}

function StoreBadge({ name }) {
  const cfg = getStoreConfig(name);
  if (cfg) {
    return (
      <div style={{
        width: 36, height: 36, borderRadius: 8, flexShrink: 0,
        background: cfg.bg, color: cfg.text,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontWeight: 700, fontSize: 11, letterSpacing: "0.05em",
        fontFamily: "system-ui, sans-serif"
      }}>
        {cfg.short}
      </div>
    );
  }
  return (
    <div style={{
      width: 36, height: 36, borderRadius: 8, flexShrink: 0,
      background: "#F0EDE8", color: "#888",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: 16
    }}>
      🧾
    </div>
  );
}

function Spinner() {
  return (
    <div style={{
      width: 16, height: 16, borderRadius: "50%",
      border: "2px solid #E8E4DF",
      borderTopColor: "#4A90D9",
      animation: "spin 0.8s linear infinite",
      display: "inline-block"
    }} />
  );
}

export default function BonnetjesScanner() {
  const [receipts, setReceipts] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);

  const processFiles = useCallback(async (files) => {
    const imageFiles = Array.from(files).filter(f =>
      /\.(jpg|jpeg|png|webp|gif|img)$/i.test(f.name) || f.type.startsWith("image/")
    );
    if (!imageFiles.length) return;

    setProcessing(true);
    const newEntries = imageFiles.map(f => ({
      id: Math.random().toString(36).slice(2),
      name: f.name,
      status: "laden",
      totaal: null, winkel: null, datum: null,
      preview: URL.createObjectURL(f)
    }));
    setReceipts(prev => [...prev, ...newEntries]);

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      const entry = newEntries[i];
      try {
        const base64 = await fileToBase64(file);
        const result = await analyzeReceipt(base64, getMimeType(file));
        setReceipts(prev => prev.map(r =>
          r.id === entry.id ? { ...r, status: "klaar", ...result } : r
        ));
      } catch {
        setReceipts(prev => prev.map(r =>
          r.id === entry.id ? { ...r, status: "fout", totaal: "e" } : r
        ));
      }
    }
    setProcessing(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const totaalSom = receipts
    .filter(r => r.status === "klaar" && r.totaal !== "?" && r.totaal !== "e")
    .reduce((sum, r) => sum + parseFloat(r.totaal || 0), 0);

  const klaarAantal = receipts.filter(r => r.status === "klaar").length;

  return (
    <div style={{
      minHeight: "100vh",
      background: "#FAF8F5",
      fontFamily: "'Inter', system-ui, sans-serif",
      padding: "2rem 1rem"
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap');
        * { box-sizing: border-box; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        .receipt-row { animation: fadeUp 0.3s ease forwards; }
        .upload-btn:hover { background: #4A90D9 !important; color: white !important; }
        .clear-btn:hover { background: #F5EEE8 !important; }
      `}</style>

      <div style={{ maxWidth: 680, margin: "0 auto" }}>

        <div style={{ marginBottom: "2rem", textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🧾</div>
          <h1 style={{ fontSize: 22, fontWeight: 600, color: "#1A1A1A", marginBottom: 4 }}>
            Bonnetjesscanner
          </h1>
          <p style={{ fontSize: 14, color: "#999", margin: 0 }}>
            Upload je bonnetjes — bedragen worden automatisch uitgelezen
          </p>
        </div>

        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => document.getElementById("file-input").click()}
          style={{
            border: `2px dashed ${isDragging ? "#4A90D9" : "#D8D3CC"}`,
            borderRadius: 16,
            padding: "2rem",
            textAlign: "center",
            cursor: "pointer",
            background: isDragging ? "#EEF6FF" : "#FFF",
            transition: "all 0.2s ease",
            marginBottom: "1.5rem"
          }}
        >
          <input
            id="file-input"
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.gif,.img,image/*"
            onChange={(e) => processFiles(e.target.files)}
            style={{ display: "none" }}
          />
          <div style={{ fontSize: 28, marginBottom: 8 }}>📁</div>
          <div style={{ fontSize: 15, fontWeight: 500, color: "#444", marginBottom: 4 }}>
            Sleep bonnetjes hierheen
          </div>
          <div style={{ fontSize: 13, color: "#BBB", marginBottom: 16 }}>
            jpg, jpeg, png, webp — meerdere tegelijk
          </div>
          <button className="upload-btn" style={{
            background: "#FFF",
            border: "1.5px solid #4A90D9",
            color: "#4A90D9",
            padding: "8px 20px",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
            transition: "all 0.15s"
          }}>
            Bestanden kiezen
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: "1.5rem", justifyContent: "center", alignItems: "center" }}>
          {[
            { label: "AH", bg: "#007BC7", text: "#fff" },
            { label: "JU", bg: "#FFC800", text: "#1A1A1A" },
            { label: "LI", bg: "#0050AA", text: "#FFD700" },
            { label: "DI", bg: "#E30613", text: "#fff" },
          ].map(s => (
            <div key={s.label} style={{
              width: 30, height: 30, borderRadius: 7,
              background: s.bg, color: s.text,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontWeight: 700, fontSize: 10, opacity: 0.55
            }}>{s.label}</div>
          ))}
          <span style={{ fontSize: 12, color: "#CCC", marginLeft: 4 }}>
            Winkels worden automatisch herkend
          </span>
        </div>

        {receipts.length > 0 && (
          <div style={{
            background: "#FFF",
            borderRadius: 16,
            border: "1px solid #EDE9E3",
            overflow: "hidden"
          }}>
            <div style={{
              display: "grid",
              gridTemplateColumns: "36px 1fr 110px 80px",
              gap: "0 12px",
              padding: "10px 16px",
              background: "#F7F4F0",
              fontSize: 11,
              fontWeight: 500,
              color: "#BBB",
              letterSpacing: "0.08em",
              textTransform: "uppercase"
            }}>
              <span></span>
              <span>Bestand</span>
              <span>Winkel</span>
              <span style={{ textAlign: "right" }}>Totaal</span>
            </div>

            {receipts.map((r, i) => (
              <div key={r.id} className="receipt-row" style={{
                display: "grid",
                gridTemplateColumns: "36px 1fr 110px 80px",
                gap: "0 12px",
                padding: "12px 16px",
                borderTop: i === 0 ? "none" : "1px solid #F2EEE9",
                alignItems: "center"
              }}>
                <StoreBadge name={r.winkel} />

                <div style={{ overflow: "hidden" }}>
                  <div style={{
                    fontSize: 13, fontWeight: 500, color: "#333",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"
                  }}>
                    {r.name}
                  </div>
                  {r.status === "klaar" && r.datum && r.datum !== "onbekend" && (
                    <div style={{ fontSize: 11, color: "#BBB", marginTop: 2 }}>{r.datum}</div>
                  )}
                  {r.status === "fout" && (
                    <div style={{ fontSize: 11, color: "#E57373", marginTop: 2 }}>Kon niet worden uitgelezen</div>
                  )}
                </div>

                <div style={{ fontSize: 12, color: "#999", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {r.status === "klaar" ? (r.winkel || "Onbekend") : ""}
                </div>

                <div style={{ textAlign: "right" }}>
                  {r.status === "laden" && <Spinner />}
                  {r.status === "klaar" && (
                    <span style={{ fontSize: 15, fontWeight: 600, color: "#2D7D46" }}>
                      € {parseFloat(r.totaal || 0).toFixed(2)}
                    </span>
                  )}
                  {r.status === "fout" && (
                    <span style={{ fontSize: 13, color: "#E57373" }}>—</span>
                  )}
                </div>
              </div>
            ))}

            {klaarAantal > 0 && (
              <div style={{
                display: "grid",
                gridTemplateColumns: "36px 1fr 110px 80px",
                gap: "0 12px",
                padding: "12px 16px",
                borderTop: "2px solid #EDE9E3",
                background: "#FAFAF8",
                alignItems: "center"
              }}>
                <div />
                <div style={{ fontSize: 13, color: "#999" }}>
                  {klaarAantal} bonnetje{klaarAantal !== 1 ? "s" : ""}
                </div>
                <div style={{ fontSize: 12, fontWeight: 500, color: "#999" }}>Totaal</div>
                <div style={{ textAlign: "right", fontSize: 17, fontWeight: 600, color: "#1A1A1A" }}>
                  € {totaalSom.toFixed(2)}
                </div>
              </div>
            )}
          </div>
        )}

        {receipts.length === 0 && (
          <div style={{ textAlign: "center", padding: "1rem 0", color: "#CCC", fontSize: 13 }}>
            Nog geen bonnetjes geladen
          </div>
        )}

        {receipts.length > 0 && !processing && (
          <div style={{ textAlign: "right", marginTop: 12 }}>
            <button
              className="clear-btn"
              onClick={() => setReceipts([])}
              style={{
                background: "transparent",
                border: "1px solid #E8E4DF",
                color: "#BBB",
                padding: "6px 14px",
                borderRadius: 8,
                fontSize: 12,
                cursor: "pointer",
                transition: "background 0.15s"
              }}
            >
              Lijst wissen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
