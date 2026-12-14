import { useRef, useState } from "react";
import MediaCenter from "./MediaCenter";
import LeagueVotingPage from "../../pages/LeagueVotingPage";
import { uploadCarFile } from "../../lib/carUploads";
import { useLeagueAccess } from "../../lib/roleAccess";
import "../../styles/mediaRequirementsHub.css";

import useIsMobile from "../../mobile/useIsMobile";
import { useTeamTheme } from "../../lib/useTeamTheme";
import { getUpcomingRaceByDate } from "../../utils/raceHelpers";
import "../../styles/mediaPhone.css";

const paths = {
 interviews:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8",
 uploads:"M3 8h4l2-3h6l2 3h4v12H3z M16 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
 voting:"M4 4h16v16H4zM7 12l3 3 7-7"
};
function MediaPass({driver,tracks,access}){
  const team=driver?.team||access?.team;
  const theme=useTeamTheme(team||"Independent");
  const next=getUpcomingRaceByDate(tracks);
  const number=driver?.number??access?.driverNumber;
  const date=next?.date && new Date(String(next.date).slice(0,10)+"T12:00:00");
  return <>
    <div className="mp-title"><h1>Media Center</h1><a href="/career#streams">My streams ›</a></div>
    <section className="mp-pass" style={team?theme.style:undefined} aria-label="Media pass">
      <div className="mp-id"><div><small>BRL · Media pass</small><strong>{driver?.name||access?.driverName||access?.gamertag||"Race weekend"}</strong></div>
      {number!=null && number!=="" && <b>#{number}</b>}</div>
      {team&&<div className="mp-team">{theme.logoUrl&&<img alt="" src={theme.logoUrl}/>}{[team,driver?.manufacturer].filter(Boolean).join(" · ")}</div>}
      {next&&<div className="mp-next"><div><small>Next race</small><strong>{next.name}</strong></div>
      {date&&Number.isFinite(date.getTime())&&<time>{date.toLocaleDateString("en-US",{month:"short",day:"numeric"})}</time>}</div>}
    </section>
  </>;
}

const sections = [["interviews", "Interviews"], ["uploads", "Car uploads"], ["voting", "Voting"]];
const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp", "video/mp4", "video/mov", "video/quicktime"];

function CarUploads({ driver, tracks }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const lock = useRef(false);
  const raceNames = [...new Set(tracks.map(track => track.name).filter(Boolean))];

  async function upload(event) {
    event.preventDefault();
    if (lock.current || !driver) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const file = fields.get("file");
    const race = fields.get("race");
    if (!raceNames.includes(race) || !file?.size || !allowedTypes.includes(file.type)) {
      setNotice({ error: true, text: "Choose a scheduled race and a supported image or video." });
      return;
    }
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await uploadCarFile(driver.id, driver.name, race, file, "cup");
      if (!result.success) throw new Error(result.error || "Upload failed.");
      form.elements.namedItem("file").value = "";
      setNotice({ text: `${file.name} uploaded for ${race}.` });
    } catch (error) {
      setNotice({ error: true, text: error.message || "Upload failed. Try again." });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (!driver) return <p>Your account needs a linked Cup driver record to upload a car.</p>;
  if (!raceNames.length) return <p>No Cup races are scheduled for uploads.</p>;
  return (
    <form className="media-requirements-upload" onSubmit={upload}>
      <h2>Car uploads</h2>
      <label>Race<select name="race" required disabled={busy} defaultValue="">
        <option value="" disabled>Choose a race</option>
        {raceNames.map(race => <option key={race}>{race}</option>)}
      </select></label>
      <label>Photo or video<input name="file" type="file" accept={allowedTypes.join(",")} required disabled={busy} /></label>
      <button type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload car media"}</button>
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    </form>
  );
}

export default function MediaRequirementsHub({ drivers = [], tracks = [] }) {
  const { access, loading } = useLeagueAccess();
  const phone=useIsMobile();
  const [section, setSection] = useState("interviews");
  const driver = access?.driverId == null ? null : drivers.find(
    item => String(item.id) === String(access.driverId) && !item.retired
  );
  return (
    <section className="media-requirements-hub" aria-label="Media requirements">
      {phone&&<MediaPass driver={driver} tracks={tracks} access={access}/>}
      <nav aria-label="Media sections">
        {sections.map(([id, label]) => <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}>{phone&&<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={paths[id]}/></svg>}{label}</button>)}
      </nav>
      <div hidden={section !== "interviews"}><MediaCenter compact={phone} /></div>
      <div hidden={section !== "uploads"}>
        {loading ? <p role="status">Checking driver access…</p>
          : !access?.userId ? <p><a href="/login?next=%2Fmedia">Log in to upload car media</a>.</p>
          : <CarUploads key={access.userId} driver={driver} tracks={tracks} />}
      </div>
      {section === "voting" && (access?.userId
        ? (phone ? <div className="mp-voting"><LeagueVotingPage drivers={drivers} /></div> : <LeagueVotingPage drivers={drivers} />)
        : <p><a href="/login?next=%2Fmedia">Log in to open league voting</a>.</p>)}
    </section>
  );
}
