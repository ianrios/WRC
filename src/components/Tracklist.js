import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import artistData from "../constants/artistData.json";
import { mappedLinks } from "../utilities/maps";
import "./Tracklist.scss";

export function Tracklist({ tracks, releasePath, highlightedSong }) {
  const [playingIdx, setPlayingIdx] = useState(null);
  const audioRef = useRef(null);
  const trackRefs = useRef([]);

  useEffect(() => {
    if (!highlightedSong) return;
    const idx = tracks.findIndex(
      (t) => t.local_path.toLowerCase() === highlightedSong.toLowerCase()
    );
    if (idx !== -1 && trackRefs.current[idx]) {
      trackRefs.current[idx].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedSong, tracks]);

  const togglePlay = (idx) => {
    if (playingIdx === idx) {
      audioRef.current.pause();
      setPlayingIdx(null);
    } else {
      audioRef.current.src = tracks[idx].audio;
      audioRef.current.play();
      setPlayingIdx(idx);
    }
  };

  return (
    <div className="tracklist-container">
      <audio ref={audioRef} onEnded={() => setPlayingIdx(null)} />
      <h4 className="tracklist-header">Tracklist</h4>
      <div className="tracklist">
        {tracks.map((track, idx) => {
          const isPlaying = playingIdx === idx;
          const isHighlighted =
            highlightedSong &&
            track.local_path.toLowerCase() === highlightedSong.toLowerCase();

          const trackArtists =
            track.artist_ids && track.artist_ids.length > 0
              ? track.artist_ids.map((id) => artistData.find((a) => a.id === id)).filter(Boolean)
              : [];

          return (
            <div
              key={idx}
              ref={(el) => (trackRefs.current[idx] = el)}
              className={`tracklist-row${isPlaying ? " tracklist-row--playing" : ""}${isHighlighted ? " tracklist-row--highlighted" : ""}`}
            >
              <span className="tracklist-track-number">{track.track_number}</span>

              {track.audio ? (
                <button
                  className={`tracklist-play-btn${isPlaying ? " tracklist-play-btn--active" : ""}`}
                  onClick={() => togglePlay(idx)}
                  aria-label={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? "▐▐" : "▶"}
                </button>
              ) : (
                <span className="tracklist-play-btn tracklist-play-btn--disabled">▶</span>
              )}

              <div className="tracklist-track-info">
                <Link
                  to={`/release/${releasePath}/${track.local_path}`}
                  className="tracklist-track-title"
                >
                  {track.title}
                </Link>
                {trackArtists.length > 0 && (
                  <span className="tracklist-track-artists">
                    {trackArtists.map((artist, i) => (
                      <React.Fragment key={artist.id}>
                        <Link to={`/artist/${artist.local_path}`} className="tracklist-artist-link">
                          {artist.name}
                        </Link>
                        {i < trackArtists.length - 1 && ", "}
                      </React.Fragment>
                    ))}
                  </span>
                )}
              </div>

              {track.duration && (
                <span className="tracklist-duration">{track.duration}</span>
              )}

              {track.links && Object.keys(track.links).length > 0 && (
                <div className="tracklist-links">{mappedLinks(track.links)}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
