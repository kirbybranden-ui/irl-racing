import { useRef, useState } from "react";
import MediaCenter from "./MediaCenter";
import LeagueVotingPage from "../../pages/LeagueVotingPage";
import { uploadCarFile } from "../../lib/carUploads";
import { useLeagueAccess } from "../../lib/roleAccess";
import "../../styles/mediaRequirementsHub.css";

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
  const [section, setSection] = useState("interviews");
  const driver = access?.driverId == null ? null : drivers.find(
    item => String(item.id) === String(access.driverId) && !item.retired
  );
  return (
    <section className="media-requirements-hub" aria-label="Media requirements">
      <nav aria-label="Media sections">
        {sections.map(([id, label]) => <button type="button" key={id} aria-pressed={section === id} onClick={() => setSection(id)}>{label}</button>)}
      </nav>
      <div hidden={section !== "interviews"}><MediaCenter /></div>
      <div hidden={section !== "uploads"}>
        {loading ? <p role="status">Checking driver access…</p>
          : !access?.userId ? <p><a href="/login?next=%2Fmedia">Log in to upload car media</a>.</p>
          : <CarUploads key={access.userId} driver={driver} tracks={tracks} />}
      </div>
      {section === "voting" && (access?.userId
        ? <LeagueVotingPage drivers={drivers} />
        : <p><a href="/login?next=%2Fmedia">Log in to open league voting</a>.</p>)}
    </section>
  );
}
