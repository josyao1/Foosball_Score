import { useState } from 'react';
import { Expand } from 'lucide-react';
import { Dialog } from '../Dialog';
import d1Photo from './assets/division-1.png';
import d2Photo from './assets/division-2.jpg';
import d1Preview from './assets/division-1-preview.webp';
import d2Preview from './assets/division-2-preview.webp';
import './division-photos.css';

export function DivisionPhotos({ division }: { division: 'd1' | 'd2' }) {
  const [open, setOpen] = useState(false);
  const number = division === 'd1' ? 1 : 2;
  const source = division === 'd1' ? d1Photo : d2Photo;
  const preview = division === 'd1' ? d1Preview : d2Preview;
  return <>
    <figure className="division-photo">
      <button type="button" className="division-photo-open" aria-label={`Open Division ${number} photo strip`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {[0, 1, 2].map(frame =>
          <span className={`division-photo-image division-photo-frame-${frame}`} key={frame}>
            <span className={`division-photo-strip ${division}`}>
              <img src={preview} alt={`Division ${number} friends at the 2026 holiday party, photo ${frame + 1}`} width="300" height="900" loading="lazy" decoding="async" />
            </span>
          </span>
        )}
        <span className="division-photo-expand" aria-hidden="true"><Expand size={14} /></span>
      </button>
    </figure>
    {open && <Dialog title={`Division ${number} · Holiday party`} className="division-photo-dialog" closeOnBackdrop onClose={() => setOpen(false)}>
      <span className={`division-photo-strip ${division}`}>
        <img src={source} alt={`Division ${number} holiday party photo strip, 2026${division==='d1'?', with Aiden in the last photo':''}`} width="600" height="1800" />
      </span>
    </Dialog>}
  </>;
}
