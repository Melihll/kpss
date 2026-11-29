/** RECREATED from Isaiah Bjork's public status-badge visual reference.
 * Caller supplies real request state. Never schedules an automatic success.
 */
export function SessionStatusBadge({ state, label }: { state: "saving" | "saved" | "error"; label?: string }) {
  return <span className={`v5-status-badge is-${state}`} data-state={state}><i aria-hidden="true">{state==="saved"?"✓":state==="error"?"!":""}</i>{label ?? (state==="saving"?"Kaydediliyor":state==="saved"?"Kaydedildi":"Hata oluştu")}</span>;
}
