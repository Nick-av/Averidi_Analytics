import { ImageResponse } from "next/og";

export const alt = "Averidi — Business Data & Analytics";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 82px",
        background: "#f5f2ea",
        color: "#171717",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: "-1px" }}>AVERIDI</div>
        <div style={{ display: "flex", fontSize: 20, letterSpacing: "2px" }}>BUSINESS DATA &amp; ANALYTICS</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 900 }}>
        <div style={{ display: "flex", fontSize: 70, lineHeight: 1.05, fontWeight: 700, letterSpacing: "-3px" }}>
          Turn business data into clearer decisions.
        </div>
        <div style={{ display: "flex", marginTop: 30, fontSize: 27, lineHeight: 1.35 }}>
          Practical analysis, reporting, dashboards, forecasting and modeling for small and mid-sized businesses.
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", height: 86 }}>
        {[34, 49, 43, 61, 57, 72, 68, 82, 78, 94].map((height, index) => (
          <div key={index} style={{ display: "flex", width: 28, height: height + "%", background: "#171717", opacity: 0.16 + index * 0.055 }} />
        ))}
      </div>
    </div>,
    size,
  );
}
