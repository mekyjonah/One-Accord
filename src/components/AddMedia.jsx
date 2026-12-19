import { useRef, useState } from 'react';
import Recorder from './Recorder.jsx';
import { Plus, Audio } from './Icons.jsx';

// One "Add audio or video" button that opens a list like the phone's photo picker:
// Record audio (with a loop to sing along), Record a video, Photo & video library, Files.
// onFiles(files[], titleOrNull) gets whatever was chosen or recorded.
export default function AddMedia({ onFiles, name = 'Recording', busy, video = true, label = 'Add audio or video', maxSeconds = 900 }) {
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const camRef = useRef(null);
  const libRef = useRef(null);
  const fileRef = useRef(null);
  const got = (e) => { const f = [...(e.target.files || [])]; e.target.value = ''; setOpen(false); if (f.length) onFiles(f, null); };
  const choose = (ref) => { ref.current?.click(); };

  if (recording) {
    return <Recorder name={name} maxSeconds={maxSeconds} onClose={() => setRecording(false)}
      onDone={(file, secs, title) => { setRecording(false); onFiles([file], title); }} />;
  }
  return (
    <div className="add-media">
      <input ref={camRef} type="file" accept="video/*" capture="user" hidden onChange={got} />
      <input ref={libRef} type="file" accept={video ? 'video/*,audio/*' : 'audio/*'} multiple hidden onChange={got} />
      <input ref={fileRef} type="file" accept={(video ? 'audio/*,video/*,' : 'audio/*,') + '.mp3,.m4a,.wav,.ogg,.opus,.amr,.mp4,.mov'} multiple hidden onChange={got} />
      <button className="btn small add-audio" disabled={busy} aria-expanded={open} onClick={() => setOpen((o) => !o)}><Plus width={16} />{busy ? 'Uploading…' : label}</button>
      {open && !busy && (
        <>
          <div className="am-scrim" onClick={() => setOpen(false)} />
          <div className="am-sheet" role="menu" aria-label={label}>
            <button role="menuitem" onClick={() => { setOpen(false); setRecording(true); }}><span className="am-ic rec"><span className="rec-dot" /></span><span><b>Record audio</b><small>With a loop to sing along if you like</small></span></button>
            {video && <button role="menuitem" onClick={() => choose(camRef)}><span className="am-ic cam">▶</span><span><b>Record a video</b><small>Opens the camera</small></span></button>}
            <button role="menuitem" onClick={() => choose(libRef)}><span className="am-ic lib">▦</span><span><b>Photo & video library</b><small>Videos and voice memos on this phone</small></span></button>
            <button role="menuitem" onClick={() => choose(fileRef)}><span className="am-ic file"><Audio width={16} /></span><span><b>Files</b><small>MP3, M4A, WhatsApp audio…</small></span></button>
            <button className="am-cancel" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </>
      )}
    </div>
  );
}
