// The bridge and its small sun. The mark says nothing to a screen reader: the words beside it do.
export function BridgeMark({ className = '', light = false }) {
  return <svg className={className} viewBox="0 0 76 50" aria-hidden="true" focusable="false">
    <path d="M5 46V31C19 18 57 18 71 31V46H63A11 11 0 0 0 41 46H35A11 11 0 0 0 13 46Z" fill={light ? '#fff' : '#0B5D45'}/>
    <circle cx="38" cy="14" r="5" fill="#FFC83D"/>
  </svg>;
}

export function Logo({ light = false }) {
  return <span translate="no" className={`wordmark notranslate${light ? ' wordmark-light' : ''}`}><BridgeMark className="bridge-mark" light={light}/><span>Story Bridge</span></span>;
}
