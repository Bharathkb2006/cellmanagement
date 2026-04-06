import { useEffect, useMemo, useState } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import './accident-monitor.css'

const DOC_PATH = ['accidentMonitoring', 'daily']

const DEFAULT_META = {
  month: 'MAR - 26',
  title: 'ACCIDENT MONITORING DAILY',
  unit: 'Unit',
  cell: 'Cell',
  issueNo: '',
  docNo: '',
}

const DEFAULT_ROWS = Array.from({ length: 8 }, (_, idx) => ({
  sno: String(idx + 1),
  date: '',
  shift: '',
  details: '',
  counter: '',
  resp: '',
  tgtDate: '',
  status: '',
}))

const DAYS = [
  { day: 1, cx: 130, cy: 15 }, { day: 2, cx: 154, cy: 15 }, { day: 3, cx: 178, cy: 15 },
  { day: 4, cx: 202, cy: 15 }, { day: 5, cx: 226, cy: 15 }, { day: 6, cx: 250, cy: 15 },
  { day: 7, cx: 250, cy: 39 }, { day: 8, cx: 274, cy: 63 }, { day: 9, cx: 298, cy: 63 },
  { day: 10, cx: 298, cy: 87 }, { day: 11, cx: 298, cy: 111 }, { day: 12, cx: 298, cy: 135 },
  { day: 13, cx: 298, cy: 159 }, { day: 14, cx: 274, cy: 159 }, { day: 15, cx: 250, cy: 172 },
  { day: 16, cx: 250, cy: 196 }, { day: 17, cx: 226, cy: 196 }, { day: 18, cx: 202, cy: 196 },
  { day: 19, cx: 178, cy: 196 }, { day: 20, cx: 154, cy: 196 }, { day: 21, cx: 130, cy: 196 },
  { day: 22, cx: 130, cy: 172 }, { day: 23, cx: 108, cy: 159 }, { day: 24, cx: 84, cy: 159 },
  { day: 25, cx: 84, cy: 135 }, { day: 26, cx: 84, cy: 111 }, { day: 27, cx: 84, cy: 87 },
  { day: 28, cx: 84, cy: 63 }, { day: 29, cx: 108, cy: 63 }, { day: 30, cx: 130, cy: 39 },
  { day: 31, cx: 154, cy: 39 },
]

function ShiftMap({ shift, dayStates, activeState, onDayClick }) {
  return (
    <svg className="acc-map-svg" viewBox="0 0 400 260">
      <circle cx="190" cy="110" r="65" fill="none" stroke="#000" strokeWidth="1" />
      <text x="190" y="100" textAnchor="middle" fontSize="12" fontWeight="bold">{shift}</text>
      <text x="190" y="120" textAnchor="middle" fontSize="12" fontWeight="bold">DAILY</text>
      <text x="190" y="135" textAnchor="middle" fontSize="12" fontWeight="bold">ACCIDENT</text>
      {DAYS.map(({ day, cx, cy }) => (
        <g key={`${shift}-${day}`}>
          <circle
            className="acc-day"
            cx={cx}
            cy={cy}
            r="10"
            data-day={day}
            data-state={dayStates[String(day)] || undefined}
            onClick={() => onDayClick(day, activeState)}
          />
          <text x={cx} y={cy + 3} textAnchor="middle" fontSize="10">{day}</text>
        </g>
      ))}
    </svg>
  )
}

function App() {
  const [activeState, setActiveState] = useState(null)
  const [slideIndex, setSlideIndex] = useState(0)
  const [meta, setMeta] = useState(DEFAULT_META)
  const [rows, setRows] = useState(DEFAULT_ROWS)
  const [dayStates, setDayStates] = useState({ A: {}, B: {} })
  const [isLoaded, setIsLoaded] = useState(false)

  const ref = useMemo(() => doc(db, DOC_PATH[0], DOC_PATH[1]), [])

  useEffect(() => {
    const unsub = onSnapshot(ref, (snap) => {
      const data = snap.data()
      if (data?.meta) setMeta((prev) => ({ ...prev, ...data.meta }))
      if (Array.isArray(data?.rows)) setRows(data.rows.slice(0, 8))
      if (data?.dayStates?.A || data?.dayStates?.B) {
        setDayStates({
          A: data?.dayStates?.A || {},
          B: data?.dayStates?.B || {},
        })
      }
      setIsLoaded(true)
    })
    return () => unsub()
  }, [ref])

  useEffect(() => {
    if (!isLoaded) return
    const payload = { meta, rows, dayStates, updatedAt: serverTimestamp() }
    setDoc(ref, payload, { merge: true }).catch((err) => {
      // eslint-disable-next-line no-console
      console.error('Firestore save failed:', err)
    })
  }, [dayStates, isLoaded, meta, ref, rows])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') setSlideIndex(1)
      if (e.key === 'ArrowLeft') setSlideIndex(0)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const updateDayState = (shiftKey, day, state) => {
    if (!state) return
    setDayStates((prev) => ({
      ...prev,
      [shiftKey]: {
        ...prev[shiftKey],
        [String(day)]: state,
      },
    }))
  }

  return (
    <div className="acc-monitor-page-body">
      <button
        type="button"
        className="s-back-btn"
        aria-label="Go back"
        onClick={() => window.history.back()}
      >
        <span className="s-back-btn-icon" />
      </button>

      <div className="acc-monitor-shell">
        <div className="acc-two-slide">
          <div className="acc-two-slide-track" style={{ transform: `translateX(-${slideIndex * 50}%)` }}>
            {[0, 1].map((slide) => (
              <div className="acc-two-slide-item" key={slide}>
                <div className="acc-monitor-frame">
                  <div className="acc-monitor-header-row">
                    <div className="acc-monitor-header-cell">
                      <div>Month</div>
                      <table className="acc-monitor-meta-table"><tbody><tr><th>Month</th><td>{meta.month}</td></tr></tbody></table>
                    </div>
                    <div className="acc-monitor-header-cell">
                      <div className="acc-monitor-header-title">{meta.title}</div>
                    </div>
                    <div className="acc-monitor-header-cell">
                      <table className="acc-monitor-meta-table">
                        <tbody>
                          <tr><th>Unit</th><td>{meta.unit}</td></tr>
                          <tr><th>Cell</th><td>{meta.cell}</td></tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="acc-monitor-map-row">
                    <div className="acc-monitor-shift-block">
                      <div className="acc-monitor-shift-title">SHIFT A DAILY ACCIDENT</div>
                      <ShiftMap shift="SHIFT A" dayStates={dayStates.A} activeState={activeState} onDayClick={(day, state) => updateDayState('A', day, state)} />
                    </div>

                    <div className="acc-monitor-shift-block">
                      <div className="acc-monitor-shift-title">SHIFT B DAILY ACCIDENT</div>
                      <ShiftMap shift="SHIFT B" dayStates={dayStates.B} activeState={activeState} onDayClick={(day, state) => updateDayState('B', day, state)} />
                    </div>

                    <div className="acc-monitor-legend">
                      <div className="acc-legend-title">Legend</div>
                      {[
                        { key: 'accident', label: 'Accident', swatch: 'acc-legend-swatch--accident' },
                        { key: 'near', label: 'Near Miss', swatch: 'acc-legend-swatch--near' },
                        { key: 'safe', label: 'No Accident', swatch: 'acc-legend-swatch--safe' },
                        { key: 'none', label: 'No plan /', swatch: 'acc-legend-swatch--none' },
                      ].map((item) => (
                        <div className="acc-legend-row" key={item.key}>
                          <button
                            type="button"
                            className={`acc-legend-item ${activeState === item.key ? 'is-active' : ''}`}
                            onClick={() => setActiveState(item.key)}
                          >
                            <span className={`acc-legend-swatch ${item.swatch}`} />
                            <span className="acc-legend-label">{item.label}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <table className="acc-monitor-table">
                    <thead>
                      <tr>
                        <th>S.no</th><th>Date</th><th>Shift</th><th>Accident details</th>
                        <th>Counter measure</th><th>Resp.</th><th>Tgt. Date</th><th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, idx) => (
                        <tr key={idx}>
                          <td>{r.sno || idx + 1}</td>
                          <td>{r.date || ''}</td>
                          <td>{r.shift || ''}</td>
                          <td>{r.details || ''}</td>
                          <td>{r.counter || ''}</td>
                          <td>{r.resp || ''}</td>
                          <td>{r.tgtDate || ''}</td>
                          <td>{r.status || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="acc-monitor-footer">
                    <div>ISSUE NO : <span>{meta.issueNo}</span></div>
                    <div>DOC NO : <span>{meta.docNo}</span></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
