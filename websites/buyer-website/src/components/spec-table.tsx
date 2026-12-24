import type { SpecRow } from "@/server/catalogue";
import { External } from "./ui";

const TYPE = { manufacturer: "Manufacturer", distributor: "Distributor listing", seller: "Provided by seller" } as const;
export const SourceTag = ({ s }: { s: Pick<SpecRow, "source_type" | "source_url" | "source_label"> }) => (
  <>{s.source_url && <External href={s.source_url}>{s.source_label ?? TYPE[s.source_type]}</External>}{!s.source_url && s.source_type === "manufacturer" && TYPE.manufacturer}{s.source_type !== "manufacturer" && <> <span className="pill warn">{TYPE[s.source_type]}</span></>}</>
);
export const SpecTable = ({ rows, caption }: { rows: SpecRow[]; caption: string }) => (
  <div className="scroll"><table className="spec-table"><caption className="sr">{caption}</caption><tbody>
    {rows.map((s) => <tr key={s.key}><th scope="row">{s.label}</th><td>{s.text}</td><td className="src"><SourceTag s={s} /></td></tr>)}
  </tbody></table></div>
);
