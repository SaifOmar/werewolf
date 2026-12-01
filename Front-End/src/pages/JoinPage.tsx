import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useGameStore } from "../store/gameStore";
import { connectAndJoin } from "../store/sockets";
import { getSessionItem, setSessionItem } from "../utils/safeSessionStorage";
import "./JoinPage.css";

type PageStatus = "loading" | "error";

function JoinPage() {
  const { gameCode: urlCode } = useParams<{ gameCode: string }>();
  const navigate = useNavigate();
  const code = urlCode?.toLowerCase() || "";
  const isValidCode = code.length === 6;
  const [status, setStatus] = useState<PageStatus>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [playerName, setPlayerName] = useState(() => getSessionItem("werewolf_playerName") || "");
  const [submitted, setSubmitted] = useState(() => (getSessionItem("werewolf_playerName") || "").trim().length >= 2);

  useEffect(() => {
    if (!isValidCode || !submitted) return;
    const cancelJoin = connectAndJoin({ gameCode: code, playerName: playerName.trim() });
    const timeout = setTimeout(() => {
      if (useGameStore.getState().gameCode !== code) {
        setStatus("error");
        setErrorMsg("Could not join game. It may not exist or has already started.");
      }
    }, 10000);
    return () => { cancelJoin(); clearTimeout(timeout); };
  }, [code, isValidCode, playerName, submitted]);

  const submitName = () => {
    const name = playerName.trim();
    if (name.length < 2 || name.length > 20) {
      setErrorMsg(name.length < 2 ? "Name must be at least 2 characters" : "Name must be 20 characters or less");
      return;
    }
    setSessionItem("werewolf_playerName", name);
    setErrorMsg("");
    setStatus("loading");
    setSubmitted(true);
  };

  if (!isValidCode || status === "error") {
    return (
      <div className="join-page">
        <div className="join-vignette" />
        <div className="join-card">
          <h2 className="join-title">{isValidCode ? "COULDN'T JOIN" : "INVALID LINK"}</h2>
          <p className="join-subtitle">{isValidCode ? errorMsg : "This game link isn't valid."}</p>
          <button className="join-home-btn" onClick={() => navigate("/")}>GO HOME</button>
        </div>
      </div>
    );
  }

  if (!submitted) {
    return (
      <div className="join-page">
        <div className="join-vignette" />
        <div className="join-card">
          <h2 className="join-title">CHOOSE YOUR NAME</h2>
          <input className="join-name-input" value={playerName} onChange={(event) => setPlayerName(event.target.value)} maxLength={20} placeholder="Enter your name" onKeyDown={(event) => event.key === "Enter" && submitName()} autoFocus />
          {errorMsg && <p className="join-subtitle">{errorMsg}</p>}
          <button className="join-home-btn" onClick={submitName}>JOIN GAME</button>
        </div>
      </div>
    );
  }

  return (
    <div className="join-page">
      <div className="join-vignette" />
      <div className="join-card">
        <div className="join-spinner" />
        <h2 className="join-title">JOINING GAME...</h2>
        <p className="join-subtitle">Setting up your disguise</p>
      </div>
    </div>
  );
}

export default JoinPage;
