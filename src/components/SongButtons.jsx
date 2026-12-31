// For the admin and leaders with the songs right, beside a song in a service list.
export default function SongButtons({ ctx, song, onEdit }) {
  if (!ctx.can('songs')) return null;
  return (
    <div className="row song-new">
      {song.status === 'pending' && <button className="btn small primary" onClick={onEdit}>Edit and approve</button>}
      <a className="btn small" href={'#/library/' + song.id}>View in song library</a>
    </div>
  );
}
