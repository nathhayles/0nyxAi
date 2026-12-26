import { referenceNote } from "../utils/createCost.js";
import { UNPRICED_TEXT } from "../utils/scenePrice.js";
import { FREE_FOR_YOU } from "../utils/ambassador.js";

export default function ScenePrice({ loading, estimate, free }) {
  return (
    <div style={{ fontSize: 12, marginBottom: 8, opacity: 0.85, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ opacity: 0.6 }}>Estimated cost:</span>
      {free ? (
        <span style={{ fontWeight: 600, color: "#fbbf24" }}>{FREE_FOR_YOU}</span>
      ) : loading ? (
        <span style={{ opacity: 0.5 }}>calculating…</span>
      ) : estimate?.total != null ? (
        <span style={{ fontWeight: 600, color: "#fbbf24" }}>
          {estimate.total} credits
          {estimate.startFrameCredits > 0 && (
            <span style={{ fontWeight: 400, opacity: 0.8 }}> (incl. {estimate.startFrameCredits} for the start frame)</span>
          )}
          {estimate.referenceSeconds > 0 && (
            <span style={{ fontWeight: 400, opacity: 0.8 }}> · this scene will be {referenceNote(estimate.referenceSeconds)}</span>
          )}
        </span>
      ) : (
        <span style={{ color: "#f87171" }}>{UNPRICED_TEXT}</span>
      )}
    </div>
  );
}
