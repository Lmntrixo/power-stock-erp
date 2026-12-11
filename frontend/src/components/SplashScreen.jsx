import { useEffect, useState } from "react";

export default function SplashScreen({ onFinish }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 4500);
    const doneTimer = setTimeout(() => onFinish(), 5000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 overflow-hidden bg-[#1b4332] transition-opacity duration-500 ${
        fading ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Image en slow-motion (zoom lent 5s) */}
      <img
        src="/splash.jpg"
        alt="PowerStock ERP"
        className="w-full h-full object-cover object-[center_20%] animate-[slowZoom_5s_ease-out_forwards]"
      />

      {/* Dégradé sombre renforcé en bas pour la lisibilité */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />

      {/* Bouton Passer discret en haut à droite */}
      <button
        type="button"
        onClick={onFinish}
        className="absolute top-5 right-5 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-medium backdrop-blur-sm transition"
      >
        Passer →
      </button>

      {/* Titre + 3 phrases animées dans la partie inférieure */}
      <div className="absolute inset-x-0 bottom-0 px-6 pb-10 sm:pb-12 max-w-2xl mx-auto text-center text-white">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight drop-shadow-lg mb-4 opacity-0 animate-[fadeUp_0.6s_ease-out_forwards]">
          PowerStock <span className="text-emerald-400">ERP</span>
        </h1>

        <div className="space-y-2 text-sm sm:text-base font-medium">
          <p className="opacity-0 animate-[slideFromLeft_0.7s_ease-out_0.3s_forwards] text-emerald-100 drop-shadow">
            Votre boutique sous contrôle, même à distance.
          </p>
          <p className="opacity-0 animate-[slideFromRight_0.7s_ease-out_1.2s_forwards] text-white font-semibold drop-shadow">
            Chaque produit compté. Chaque franc maîtrisé.
          </p>
          <p className="opacity-0 animate-[slideFromLeft_0.7s_ease-out_2.1s_forwards] text-emerald-300 font-semibold drop-shadow">
            Fini les cahiers. Place à la clarté.
          </p>
        </div>
      </div>

      <style>{`
        @keyframes slowZoom {
          from { transform: scale(1); }
          to   { transform: scale(1.1); }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideFromLeft {
          from { opacity: 0; transform: translateX(-48px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes slideFromRight {
          from { opacity: 0; transform: translateX(48px); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}