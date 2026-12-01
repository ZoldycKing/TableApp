/** Temporary probe — should fail design-guard:ci */
export function DesignGuardProbe() {
  return (
    <div style={{ color: '#ff00aa', backgroundColor: 'rgb(255, 0, 170)' }}>
      <select aria-label="probe">
        <option>one</option>
      </select>
    </div>
  )
}
