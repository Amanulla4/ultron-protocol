import React from "react";
import Landing from "./components/Landing";
import ChatScreen from "./components/ChatScreen";
import RoastMode from "./components/RoastMode";
import BattleMode from "./components/BattleMode";
import BriefingMode from "./components/BriefingMode";
import PredictMode from "./components/PredictMode";
import OriginMode from "./components/OriginMode";
import { useRoute } from "./utils/useRoute";

export default function App() {
  const [path, navigate] = useRoute();
  const goHome = () => navigate("/");

  if (path === "/chat") return <ChatScreen onBack={goHome} />;
  if (path === "/roast") return <RoastMode onBack={goHome} />;
  if (path === "/battle") return <BattleMode onBack={goHome} />;
  if (path === "/briefing") return <BriefingMode onBack={goHome} />;
  if (path === "/predict") return <PredictMode onBack={goHome} />;
  if (path === "/origin") return <OriginMode onBack={goHome} />;

  return (
    <Landing
      onEnterChat={() => navigate("/chat")}
      onEnterRoast={() => navigate("/roast")}
      onEnterBattle={() => navigate("/battle")}
      onEnterBriefing={() => navigate("/briefing")}
      onEnterPredict={() => navigate("/predict")}
      onEnterOrigin={() => navigate("/origin")}
    />
  );
}
