import { useState, useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { io } from "socket.io-client";
import { VideoScene } from "./VideoScene";

const host =
  typeof window !== "undefined" ? window.location.hostname : "localhost";
const socket = io(`http://${host}:3001`);

export default function OculosVR() {
  const [videoSrc] = useState("/seu-video.mp4");
  const [playing, setPlaying] = useState(false);
  const [distortion, setDistortion] = useState(1.0);
  const [showGuide, setShowGuide] = useState(true);
  const [flipRightEye, setFlipRightEye] = useState(true);
  const [celularAtivado, setCelularAtivado] = useState(false);

  const ultimaConfigRef = useRef(null);

  useEffect(() => {
    socket.on("aplicar-configuracao", (dados) => {
      ultimaConfigRef.current = dados;
      if (celularAtivado) setPlaying(Boolean(dados.playing));
      setDistortion(dados.distortion);
      setShowGuide(dados.showGuide);
      setFlipRightEye(dados.flipRightEye);
    });

    return () => socket.off("aplicar-configuracao");
  }, [celularAtivado]);

  const handleAtivarVR = () => {
    setCelularAtivado(true);
    if (ultimaConfigRef.current) {
      setPlaying(Boolean(ultimaConfigRef.current.playing));
    }

    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch((err) => console.log(err));
    }
  };

  if (!celularAtivado) {
    return (
      <div
        onClick={handleAtivarVR}
        style={{
          width: "100vw",
          height: "100vh",
          background: "#000",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          cursor: "pointer",
        }}
      >
        <p style={{ color: "#fff", fontSize: "14px", fontFamily: "sans-serif" }}>
          Toque para iniciar o Óculos VR.
        </p>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        width: "100vw",
        height: "100vh",
        background: "#000",
        margin: 0,
        padding: 0,
        overflow: "hidden",
      }}
    >
      <div style={{ width: "50%", height: "100%", borderRight: "1px solid #111" }}>
        <Canvas camera={{ fov: 65, position: [0, 0, 0] }}>
          <VideoScene
            videoUrl={videoSrc}
            playing={playing}
            distortionLevel={distortion}
            showGuide={showGuide}
            flipRightEye={false}
          />
        </Canvas>
      </div>
      <div style={{ width: "50%", height: "100%" }}>
        <Canvas camera={{ fov: 65, position: [0, 0, 0] }}>
          <VideoScene
            videoUrl={videoSrc}
            playing={playing}
            distortionLevel={distortion}
            showGuide={showGuide}
            flipRightEye={flipRightEye}
          />
        </Canvas>
      </div>
    </div>
  );
}