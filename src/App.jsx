import React, { useState } from "react";
import Landing from "./components/Landing";
import ChatScreen from "./components/ChatScreen";
import RoastMode from "./components/RoastMode";
import PredictMode from "./components/PredictMode";
import OriginMode from "./components/OriginMode";

export default function App() {
  const [screen, setScreen] = useState("landing"); // landing | chat | roast | predict | origin

  if (screen === "chat") return <ChatScreen onBack={() => setScreen("landing")} />;
  if (screen === "roast") return <RoastMode onBack={() => setScreen("landing")} />;
  if (screen === "predict") return <PredictMode onBack={() => setScreen("landing")} />;
  if (screen === "origin") return <OriginMode onBack={() => setScreen("landing")} />;

  return (
    <Landing
      onEnterChat={() => setScreen("chat")}
      onEnterRoast={() => setScreen("roast")}
      onEnterPredict={() => setScreen("predict")}
      onEnterOrigin={() => setScreen("origin")}
    />
  );
}