import { useState, useEffect, useRef } from "react";
import { Canvas, extend, useFrame } from "@react-three/fiber";
import { useVideoTexture, shaderMaterial } from "@react-three/drei";
import * as THREE from "three";
import { io } from "socket.io-client";
import { MultifocalShader } from "./assets/shaders/MultifocalShader";

const MultifocalMaterial = shaderMaterial(
  {
    tDiffuse: null,
    uDistortion: 1.0,
    uShowGuide: 1.0,
    uFlipRightEye: 1.0,
    uLensColor: new THREE.Vector3(1.0, 1.0, 1.0),
    uFilterIntensity: 0.0,
    uGradientMode: 0.0,
    uAntiReflex: 1.0,
  },
  MultifocalShader.vertexShader,
  MultifocalShader.fragmentShader,
);

extend({ MultifocalMaterial });

const IP_DINAMICO =
  typeof window !== "undefined" ? window.location.hostname : "localhost";
const socket = io(`http://${IP_DINAMICO}:3001`);

const VIDEO_SRC = "/seu-video.mp4";

const CORES_LENTES = {
  cinza: new THREE.Vector3(0.2, 0.2, 0.2),
  marrom: new THREE.Vector3(0.35, 0.2, 0.08),
  g15: new THREE.Vector3(0.12, 0.22, 0.15),
};

function VideoScene({
  videoUrl,
  playing,
  distortionLevel,
  showGuide,
  flipRightEye,
  lensColor,
  filterIntensityTarget,
  gradientMode,
  antiReflex,
}) {
  const materialRef = useRef();

  const texture = useVideoTexture(videoUrl, {
    unsuspend: "canplaythrough",
    crossOrigin: "anonymous",
    loop: true,
    muted: true,
    playsInline: true,
  });

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.uDistortion = distortionLevel;
      materialRef.current.uShowGuide = showGuide ? 1.0 : 0.0;
      materialRef.current.uFlipRightEye = flipRightEye ? 1.0 : 0.0;
      materialRef.current.uLensColor =
        CORES_LENTES[lensColor] || new THREE.Vector3(1, 1, 1);
      materialRef.current.uGradientMode = gradientMode;
      materialRef.current.uAntiReflex = antiReflex ? 1.0 : 0.0;
    }
  }, [
    distortionLevel,
    showGuide,
    flipRightEye,
    lensColor,
    gradientMode,
    antiReflex,
  ]);

  useEffect(() => {
  const video = texture?.image;
  if (!video) return;

  if (playing) {
    const tentarPlay = () => {
      video
        .play()
        .catch((err) => console.log("Erro ao reproduzir vídeo:", err));
    };

    if (video.readyState >= 2) {
      tentarPlay();
    } else {
      video.addEventListener("canplay", tentarPlay, { once: true });
      return () => video.removeEventListener("canplay", tentarPlay);
    }
  } else {
    video.pause();
  }
}, [playing, texture]);

  useFrame((state, delta) => {
    if (materialRef.current) {
      const atual = materialRef.current.uFilterIntensity;
      const alvo = filterIntensityTarget;

      if (Math.abs(atual - alvo) < 0.001) {
        materialRef.current.uFilterIntensity = alvo;
      } else {
        materialRef.current.uFilterIntensity = THREE.MathUtils.lerp(
          atual,
          alvo,
          delta * 0.85,
        );
      }
    }
  });

  return (
    <mesh position={[0, 0, -2.0]}>
      <planeGeometry args={[4.0, 2.25]} />
      <multifocalMaterial
        ref={materialRef}
        tDiffuse={texture}
        side={THREE.DoubleSide}
        transparent
      />
    </mesh>
  );
}

function ControlePC() {
  const [distortion, setDistortion] = useState(1.0);
  const [activePreset, setActivePreset] = useState("maior");
  const [showGuide, setShowGuide] = useState(true);
  const [playing, setPlaying] = useState(false);

  const [lensColor, setLensColor] = useState("cinza");
  const [filterIntensity, setFilterIntensity] = useState(0.0);
  const [gradientMode, setGradientMode] = useState(0.0);
  const [antiReflex, setAntiReflex] = useState(true);
  const [tipoDemonstracao, setTipoDemonstracao] = useState("fotossensivel");

  const [fotoAtivo, setFotoAtivo] = useState(false);
  const nullRef = useRef(null);

  const [isListening, setIsListening] = useState(false);
  const [transcricao, setTranscricao] = useState("");

  const recognitionRef = useRef(null);
  const timeoutRef = useRef(null);

  const presets = [
    { id: "maior", label: "Alto", value: 1.4 },
    { id: "medio-maior", label: "Média/Alta", value: 0.9 },
    { id: "medio-menor", label: "Média/Baixa", value: 0.5 },
    { id: "quase-nada", label: "Mínima", value: 0.1 },
  ];

  useEffect(() => {
    socket.emit("mudar-configuracao", {
      distortion,
      activePreset,
      showGuide,
      playing,
      lensColor,
      filterIntensity,
      gradientMode,
      antiReflex,
      flipRightEye: true,
    });
  }, [
    distortion,
    activePreset,
    showGuide,
    playing,
    lensColor,
    filterIntensity,
    gradientMode,
    antiReflex,
  ]);

  const porcentagemExibida = Math.round((filterIntensity / 0.9) * 100);

  const ativarModoSol = () => {
    setTipoDemonstracao("sol");
    setFilterIntensity(0.9);
  };

  const ativarModoFotossensivel = () => {
    setFotoAtivo(false);
    setTipoDemonstracao("fotossensivel");
    setFilterIntensity(0.0);
  };

  const handleToggleFotossensivel = () => {
    if (fotoAtivo) {
      setFilterIntensity(0.0);
      setFotoAtivo(false);
    } else {
      setFilterIntensity(0.9);
      setFotoAtivo(true);
    }
  };

  const falarResposta = (textoParaFalar) => {
    socket.emit("falar-no-servidor", { texto: textoParaFalar });
  };

  const iniciarReconhecimentoVoz = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert(
        "Seu navegador não suporta comandos de voz. Use o Google Chrome!",
      );
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.abort();
    }
    clearTimeout(timeoutRef.current);

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;

    recognition.lang = "pt-BR";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      timeoutRef.current = setTimeout(() => {
        recognition.abort();
        setIsListening(false);
      }, 10000);
    };

    recognition.onend = () => setIsListening(false);

    recognition.onresult = (event) => {
      clearTimeout(timeoutRef.current);

      const ultimaFala = event.results[0][0].transcript.toLowerCase();
      setTranscricao(ultimaFala);

      if (
        ultimaFala.includes("maria desativar fotossensíveis") ||
        ultimaFala.includes("maria desativar lente fotossensíveis") ||
        ultimaFala.includes("maria desativar lente fotos sensíveis") ||
        ultimaFala.includes("maria desativar lente foto sensíveis") ||
        ultimaFala.includes("maria desativar lentes fotossensíveis") ||
        ultimaFala.includes("maria desativar lentes fotos sensíveis") ||
        ultimaFala.includes("maria desativar lentes foto sensíveis") ||
        ultimaFala.includes("maria desativar foto sensíveis") ||
        ultimaFala.includes("maria desativar fotos sensíveis") ||
        ultimaFala.includes("clarear")
      ) {
        falarResposta("Desativando lentes fotossensíveis");
        setTipoDemonstracao("fotossensivel");
        setFilterIntensity(0.0);
        setFotoAtivo(false);
      } else if (
        ultimaFala.includes("maria ativar fotossensíveis") ||
        ultimaFala.includes("maria ativar lente fotossensíveis") ||
        ultimaFala.includes("maria ativar lente fotos sensíveis") ||
        ultimaFala.includes("maria ativar lente foto sensíveis") ||
        ultimaFala.includes("maria ativar lentes fotossensíveis") ||
        ultimaFala.includes("maria ativar lentes fotos sensíveis") ||
        ultimaFala.includes("maria ativar lentes foto sensíveis") ||
        ultimaFala.includes("maria ativar foto sensíveis") ||
        ultimaFala.includes("maria ativar fotos sensíveis") ||
        ultimaFala.includes("escurecer")
      ) {
        falarResposta("Ativando lentes fotossensíveis");
        setTipoDemonstracao("fotossensivel");
        setFilterIntensity(0.9);
        setFotoAtivo(true);
      } else if (
        ultimaFala.includes("ativar óculos de sol") ||
        ultimaFala.includes("modo sol") ||
        ultimaFala.includes("modo solar")
      ) {
        setTipoDemonstracao("sol");
        let falaConfirmacao = "Modo solar ativado";

        if (ultimaFala.includes("marrom")) {
          setLensColor("marrom");
          falaConfirmacao += " marrom";
        } else if (ultimaFala.includes("g15") || ultimaFala.includes("g 15")) {
          setLensColor("g15");
          falaConfirmacao += " g 15";
        } else {
          setLensColor("cinza");
          falaConfirmacao += " cinza";
        }

        if (ultimaFala.includes("degrade") || ultimaFala.includes("degradê")) {
          setGradientMode(1.0);
          falaConfirmacao += " degradê";
        } else {
          setGradientMode(0.0);
          if (ultimaFala.includes("total")) falaConfirmacao += " total";
        }

        const textoSemG15 = ultimaFala.replace(/g\s*15/g, "");
        const numeroMatch = textoSemG15.match(/\d+/);

        if (numeroMatch) {
          const porcentagem = parseInt(numeroMatch[0]);
          const novaIntensidade = (porcentagem / 100) * 0.9;
          setFilterIntensity(Math.min(Math.max(novaIntensidade, 0.0), 0.9));
          falaConfirmacao += ` em ${porcentagem} por cento`;
        } else {
          setFilterIntensity(0.9);
        }

        falarResposta(falaConfirmacao);
      } else if (ultimaFala.includes("campo alto")) {
        setActivePreset("maior");
        setDistortion(1.4);
        falarResposta("Alterando para campo alto");
      } else if (
        ultimaFala.includes("campo media alta") ||
        ultimaFala.includes("campo média alta") ||
        ultimaFala.includes("campo média/alta")
      ) {
        setActivePreset("medio-maior");
        setDistortion(0.9);
        falarResposta("Alterando para campo média alta");
      } else if (
        ultimaFala.includes("campo media baixa") ||
        ultimaFala.includes("campo média baixa") ||
        ultimaFala.includes("campo média/baixa")
      ) {
        setActivePreset("medio-menor");
        setDistortion(0.5);
        falarResposta("Alterando para campo média baixa");
      } else if (
        ultimaFala.includes("campo minimo") ||
        ultimaFala.includes("campo mínimo")
      ) {
        setActivePreset("quase-nada");
        setDistortion(0.1);
        falarResposta("Alterando para campo mínimo");
      } else if (
        ultimaFala.includes("ver guia") ||
        ultimaFala.includes("mostrar guia") ||
        ultimaFala.includes("exibir guia")
      ) {
        setShowGuide(true);
        falarResposta("Exibindo linhas guias");
      } else if (
        ultimaFala.includes("ocultar guia") ||
        ultimaFala.includes("esconder guia")
      ) {
        setShowGuide(false);
        falarResposta("Ocultando linhas guias");
      } else if (
        ultimaFala.includes("desativar antirreflexo") ||
        ultimaFala.includes("desativar anti-reflexo") ||
        ultimaFala.includes("sem antirreflexo") ||
        ultimaFala.includes("sem anti-reflexo")
      ) {
        falarResposta("Antirreflexo desativado");
        setAntiReflex(false);
      } else if (
        ultimaFala.includes("ativar antirreflexo") ||
        ultimaFala.includes("ativar anti-reflexo") ||
        ultimaFala.includes("com antirreflexo") ||
        ultimaFala.includes("com anti-reflexo")
      ) {
        falarResposta("Antirreflexo ativado");
        setAntiReflex(true);
      } else if (
        ultimaFala.includes("iniciar vídeo") ||
        ultimaFala.includes("dar play") ||
        ultimaFala.includes("reproduzir")
      ) {
        falarResposta("Iniciando vídeo");
        setPlaying(true);
      } else if (
        ultimaFala.includes("pausar vídeo") ||
        ultimaFala.includes("parar vídeo") ||
        ultimaFala.includes("pausar")
      ) {
        falarResposta("Vídeo pausado");
        setPlaying(false);
      }
    };

    recognition.start();
  };

  useEffect(() => {
    const tratarAtalho = (e) => {
      if (
        e.code === "Space" &&
        e.target.tagName !== "INPUT" &&
        e.target.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        iniciarReconhecimentoVoz();
      }
    };
    window.addEventListener("keydown", tratarAtalho);
    return () => window.removeEventListener("keydown", tratarAtalho);
  }, []);

  useEffect(() => {
    socket.on("tocar-audio-cliente", (dados) => {
      if (dados.url) {
        const audio = new Audio(dados.url);
        audio.play().catch((err) => console.log("Áudio bloqueado no PC:", err));
      }
    });
    return () => socket.off("tocar-audio-cliente");
  }, []);

  const cardStyle = {
    background: "#121214",
    padding: "22px",
    borderRadius: "16px",
    border: "1px solid #202024",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
  };

  const labelStyle = {
    fontSize: "13px",
    fontWeight: "700",
    color: "#8d8d99",
    textTransform: "uppercase",
    letterSpacing: "0.8px",
  };

  const configCameraPC = { fov: 60, position: [0, 0, 0], aspect: 16 / 9 };

  return (
    <div
      style={{
        background: "#09090a",
        color: "#e1e1e6",
        minHeight: "100vh",
        fontFamily: "sans-serif",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        .layout-grid { display: grid; grid-template-columns: 1fr; gap: 20px; max-width: 1400px; margin: 0 auto; }
        @media (min-width: 950px) { .layout-grid { grid-template-columns: 1fr 1fr 1fr; } }
      `}</style>

      <div style={{ textAlign: "center", marginBottom: "24px" }}>
        <h2 style={{ fontSize: "24px", fontWeight: "800", margin: 0, color: "#fff" }}>
          VR óticas Maria Gianni
        </h2>

        <div
          style={{
            marginTop: "20px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <button
            onClick={iniciarReconhecimentoVoz}
            style={{
              padding: "12px 24px",
              background: isListening ? "#aa2834" : "#8257e5",
              color: "#fff",
              border: "none",
              borderRadius: "30px",
              cursor: "pointer",
              fontWeight: "bold",
              boxShadow: isListening
                ? "0 0 15px rgba(170, 40, 52, 0.6)"
                : "none",
              transition: "all 0.2s",
            }}
          >
            {isListening
              ? "Estou te escutando (5 Segundos)"
              : "Aperte e começe a Falar"}
          </button>
          {transcricao && (
            <p
              style={{
                fontSize: "13px",
                color: "#00b37e",
                background: "#121214",
                padding: "8px 16px",
                borderRadius: "20px",
              }}
            >
              Você disse: <i>"{transcricao}"</i>
            </p>
          )}
        </div>
      </div>

      <div className="layout-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={cardStyle}>
            <span style={labelStyle}>Play ou pause do Vídeo</span>
            <button
              onClick={() => setPlaying(!playing)}
              style={{
                width: "100%",
                padding: "18px",
                fontSize: "15px",
                fontWeight: "bold",
                background: playing ? "#f75a68" : "#00b37e",
                color: "#fff",
                border: "none",
                borderRadius: "12px",
                cursor: "pointer",
              }}
            >
              {playing ? "⏸ Pausar Video" : "▶ Executar Video"}
            </button>
          </div>

          <div style={cardStyle}>
            <span style={labelStyle}>Tratamento Antirreflexo</span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
              }}
            >
              <button
                onClick={() => setAntiReflex(true)}
                style={{
                  background: antiReflex ? "#00875f" : "#29292e",
                  color: "#fff",
                  border: "none",
                  padding: "16px",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "700",
                }}
              >
                COM AR
              </button>
              <button
                onClick={() => setAntiReflex(false)}
                style={{
                  background: !antiReflex ? "#aa2834" : "#29292e",
                  color: "#fff",
                  border: "none",
                  padding: "16px",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "700",
                }}
              >
                SEM AR
              </button>
            </div>
          </div>

          <div style={cardStyle}>
            <span style={labelStyle}>Categoria de Lente Escura</span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
              }}
            >
              <button
                onClick={ativarModoFotossensivel}
                style={{
                  background:
                    tipoDemonstracao === "fotossensivel" ? "#482042" : "#29292e",
                  color:
                    tipoDemonstracao === "fotossensivel" ? "#ff85e1" : "#fff",
                  border: "none",
                  padding: "16px",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                FOTOSSENSÍVEL
              </button>
              <button
                onClick={ativarModoSol}
                style={{
                  background: tipoDemonstracao === "sol" ? "#7c3a0d" : "#29292e",
                  color: tipoDemonstracao === "sol" ? "#ff9a52" : "#fff",
                  border: "none",
                  padding: "16px",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "bold",
                }}
              >
                ÓCULOS DE SOL
              </button>
            </div>

            {tipoDemonstracao === "fotossensivel" && (
              <button
                onClick={handleToggleFotossensivel}
                style={{
                  width: "100%",
                  padding: "16px",
                  background: fotoAtivo ? "#e1b12c" : "#8257e5",
                  color: fotoAtivo ? "#000" : "#fff",
                  border: "none",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "bold",
                  marginTop: "4px",
                }}
              >
                {fotoAtivo
                  ? "AO ENTRAR EM AMBIENTE FECHADO"
                  : "AO SAIR NO SOL (ESCURECER)"}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={cardStyle}>
            <span style={labelStyle}>
              Tonalidade & Acabamento ({porcentagemExibida}%)
            </span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: "10px",
              }}
            >
              {["cinza", "marrom", "g15"].map((cor) => (
                <button
                  key={cor}
                  onClick={() => setLensColor(cor)}
                  style={{
                    background: lensColor === cor ? "#007bff" : "#29292e",
                    color: "#fff",
                    border: "none",
                    padding: "12px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontWeight: "bold",
                    fontSize: "12px",
                  }}
                >
                  {cor}
                </button>
              ))}
            </div>

            <input
              type="range"
              min="0.0"
              max="0.90"
              step="0.01"
              value={filterIntensity}
              onChange={(e) => setFilterIntensity(parseFloat(e.target.value))}
              style={{
                width: "100%",
                height: "8px",
                background: "#29292e",
                borderRadius: "4px",
                cursor: "pointer",
                margin: "12px 0",
              }}
            />

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "10px",
              }}
            >
              <button
                onClick={() => setGradientMode(0.0)}
                style={{
                  background: gradientMode === 0.0 ? "#fff" : "#202024",
                  color: gradientMode === 0.0 ? "#000" : "#fff",
                  border: "none",
                  padding: "12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontWeight: "700",
                }}
              >
                LENTE TOTAL
              </button>
              <button
                onClick={() => setGradientMode(1.0)}
                style={{
                  background: gradientMode === 1.0 ? "#fff" : "#202024",
                  color: gradientMode === 1.0 ? "#000" : "#fff",
                  border: "none",
                  padding: "12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontWeight: "700",
                }}
              >
                DEGRADÊ
              </button>
            </div>
          </div>

          <div style={cardStyle}>
            <span style={labelStyle}>Geometria do Funil</span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
              }}
            >
              <button
                onClick={() => setShowGuide(true)}
                style={{
                  background: showGuide ? "#202024" : "#09090a",
                  color: "#fff",
                  border: "1px solid #323238",
                  padding: "12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                VER GUIA
              </button>
              <button
                onClick={() => setShowGuide(false)}
                style={{
                  background: !showGuide ? "#202024" : "#09090a",
                  color: "#fff",
                  border: "1px solid #323238",
                  padding: "12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                }}
              >
                OCULTAR GUIA
              </button>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr 1fr",
                gap: "8px",
                marginTop: "4px",
              }}
            >
              {presets.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setActivePreset(p.id);
                    setDistortion(p.value);
                  }}
                  style={{
                    padding: "14px 4px",
                    background: activePreset === p.id ? "#007bff" : "#29292e",
                    color: "#fff",
                    border: "none",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontWeight: "bold",
                    fontSize: "12px",
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} ref={nullRef}>
          <div style={{ ...cardStyle, flexGrow: 1 }}>
            <span style={labelStyle}>Visão Real do VR</span>
            <div
              style={{
                width: "100%",
                aspectRatio: "16/9",
                background: "#000",
                borderRadius: "12px",
                overflow: "hidden",
                border: "1px solid #414141",
                position: "relative",
                pointerEvents: "none",
              }}
            >
              <Canvas
                camera={configCameraPC}
                resize={{ scroll: false, debounce: 0 }}
                events={() => ({})}
                eventSource={nullRef}
              >
                <VideoScene
                  videoUrl={VIDEO_SRC}
                  playing={playing}
                  distortionLevel={distortion}
                  showGuide={showGuide}
                  flipRightEye={false}
                  lensColor={lensColor}
                  filterIntensityTarget={filterIntensity}
                  gradientMode={gradientMode}
                  antiReflex={antiReflex}
                />
              </Canvas>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OculosVR() {
  const [playing, setPlaying] = useState(false);
  const [distortion, setDistortion] = useState(1.0);
  const [showGuide, setShowGuide] = useState(true);
  const [flipRightEye, setFlipRightEye] = useState(true);
  const [celularAtivado, setCelularAtivado] = useState(false);

  const [lensColor, setLensColor] = useState("cinza");
  const [filterIntensity, setFilterIntensity] = useState(0.0);
  const [gradientMode, setGradientMode] = useState(0.0);
  const [antiReflex, setAntiReflex] = useState(true);

  const audioRef = useRef(null);
  const ultimaConfigRef = useRef(null);

  useEffect(() => {
    socket.on("aplicar-configuracao", (dados) => {
      ultimaConfigRef.current = dados;
      if (celularAtivado) setPlaying(Boolean(dados.playing));
      setDistortion(dados.distortion);
      setShowGuide(dados.showGuide);
      setFlipRightEye(dados.flipRightEye);
      setLensColor(dados.lensColor);
      setFilterIntensity(dados.filterIntensity);
      setGradientMode(dados.gradientMode);
      setAntiReflex(dados.antiReflex);
    });

    return () => {
      socket.off("aplicar-configuracao");
    };
  }, [celularAtivado]);

  useEffect(() => {
    socket.on("tocar-audio-cliente", (dados) => {
      if (dados.audioData && celularAtivado) {
        console.log("🔊 Dados de áudio recebidos, decodificando no celular...");
        const audioNativo = new Audio(
          `data:audio/mp3;base64,${dados.audioData}`,
        );
        audioNativo.play().catch((err) => {
          console.log(
            "Erro crítico na reprodução do áudio nativo do celular:",
            err,
          );
        });
      }
    });

    return () => {
      socket.off("tocar-audio-cliente");
    };
  }, [celularAtivado]);

  const handleAtivarVR = () => {
    setCelularAtivado(true);
    if (ultimaConfigRef.current) {
      setPlaying(Boolean(ultimaConfigRef.current.playing));
    }

    const audioSilencioso = new Audio();
    audioSilencioso.src =
      "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAA==";
    audioSilencioso
      .play()
      .then(() => {
        audioRef.current = audioSilencioso;
        console.log("✅ Canal de áudio do celular desbloqueado com sucesso!");
      })
      .catch((err) =>
        console.log("Erro ao inicializar áudio de segurança:", err),
      );

    const el = document.documentElement;
    if (el.requestFullscreen)
      el.requestFullscreen().catch((err) => console.log(err));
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
        <p
          style={{ color: "#fff", fontSize: "14px", fontFamily: "sans-serif" }}
        >
          Toque para iniciar o Óculos VR.
        </p>
      </div>
    );
  }

  const configCamera = {
    fov: 60,
    position: [0, 0, 0],
    aspect: window.innerWidth / 2 / window.innerHeight,
  };

  return (
    <div
      style={{
        display: "flex",
        width: "100vw",
        height: "100vh",
        background: "#000",
        overflow: "hidden",
        position: "fixed",
        left: 0,
        top: 0,
        zIndex: 99999,
      }}
    >
      <div style={{ width: "50%", height: "100%", position: "relative" }}>
        <Canvas camera={configCamera} resize={{ scroll: false, debounce: 0 }}>
          <VideoScene
            videoUrl={VIDEO_SRC}
            playing={playing}
            distortionLevel={distortion}
            showGuide={showGuide}
            flipRightEye={false}
            lensColor={lensColor}
            filterIntensityTarget={filterIntensity}
            gradientMode={gradientMode}
            antiReflex={antiReflex}
          />
        </Canvas>
      </div>
      <div style={{ width: "50%", height: "100%", position: "relative" }}>
        <Canvas camera={configCamera} resize={{ scroll: false, debounce: 0 }}>
          <VideoScene
            videoUrl={VIDEO_SRC}
            playing={playing}
            distortionLevel={distortion}
            showGuide={showGuide}
            flipRightEye={flipRightEye}
            lensColor={lensColor}
            filterIntensityTarget={filterIntensity}
            gradientMode={gradientMode}
            antiReflex={antiReflex}
          />
        </Canvas>
      </div>
    </div>
  );
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const modo = params.get("modo");

  if (modo === "pc") return <ControlePC />;
  return <OculosVR />;
}