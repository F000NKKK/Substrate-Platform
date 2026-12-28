// The same shared color field used by Yog IDLE's resource table, including
// the focused hex input + body portal interaction that must not start a
// native browser selection/drag.
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "../src/infra/theme";
import { StateStoreProvider, localStorageStore } from "../src/infra/state";
import { DataGrid } from "../src/widgets/DataGrid";
import { HexColorField } from "../src/widgets/Form/HexColorField";
import { installTauriMock } from "./tauriMock.mjs";
import "../src/infra/tokens/tokens.css";
import "../src/infra/tokens/base.css";

installTauriMock();

function ColorCell() {
  const input = useRef<HTMLInputElement>(null);
  const [hex, setHex] = useState("#138FBA");
  return <div style={{ display: "flex", gap: 6, alignItems: "center" }} onClick={event => event.stopPropagation()}>
    <input ref={input} aria-label="Resource hex" value={hex} onChange={event => setHex(event.target.value)} />
    <HexColorField aria-label="Pick resource color" value={hex} onChange={setHex}
      onOpenChange={open => { if (!open) input.current?.focus(); }} />
  </div>;
}

const rows = Array.from({ length: 60 }, (_, i) => ({ id: String(i), name: "Resources.Color" + i, value: "#1D5A78" }));
createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <StateStoreProvider store={localStorageStore}>
      <DataGrid rows={rows} getRowId={row => row.id} columns={[
        { key: "name", header: "Resource", width: 250, render: row => row.name },
        { key: "value", header: "Value", width: 320, render: row => row.id === "0" ? <ColorCell /> : row.value },
        { key: "type", header: "Type", width: 250, render: () => "Color" },
      ]} showGroupPanel={false} filterRow={false} />
    </StateStoreProvider>
  </ThemeProvider>
);
