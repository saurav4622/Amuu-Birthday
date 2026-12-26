import { AnimatePresence, motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import bgValley from '../assets/bg-valley.png';
import birthdayCake from '../assets/birthday-cake.png';
import catEntry from '../assets/cat-entry.png';
import finalGift from '../assets/final-gift.png';
import catHouse from '../assets/cat-house.png';
import rollingCat from '../assets/rolling-cat.png';
import surpriseCat from '../assets/surprise-cat.png';
import BirthdayGreeting from '../components/BirthdayGreeting';

export default function Phase1Intro() {
  const [step, setStep] = useState('knocking');
  const navigate = useNavigate();

  const balloons = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        id: i,
        x: `${10 + ((i * 15) % 80)}vw`,
        duration: 4.5 + (i % 3) * 1.1,
        delay: (i % 4) * 0.5,
      })),
    []
  );

  useEffect(() => {
    if (step === 'catPeeking') {
      const timer = setTimeout(() => setStep('catSpinning'), 2000);
      return () => clearTimeout(timer);
    }
    if (step === 'catSpinning') {
      const timer = setTimeout(() => setStep('partyRevealed'), 3000);
      return () => clearTimeout(timer);
    }
  }, [step]);

  useEffect(() => {
    if (step === 'partyRevealed') {
      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        colors: ['#fce7f3', '#fbcfe8', '#f9a8d4', '#f472b6', '#db2777', '#fcd34d'],
      });
    }
  }, [step]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#87CEEB] flex items-center justify-center">
      <BirthdayGreeting />
      <div className="relative w-full h-full md:aspect-video md:min-w-full md:min-h-full pointer-events-none">
        <img
          src={bgValley}
          alt="Valley Background"
          className="absolute inset-0 w-full h-full object-cover z-0"
        />

        <AnimatePresence mode="wait">
          {(step === 'knocking' || step === 'catPeeking' || step === 'catSpinning') && (
            <div key="house-scene" className="absolute inset-0 z-10 pointer-events-auto">
              <AnimatePresence>
                {step === 'catPeeking' && (
                  <motion.img
                    key="peeking-cat"
                    src={catEntry}
                    alt="Peeking Cat"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ opacity: 0, scale: 0 }}
                    transition={{ duration: 0.5 }}
                    className="absolute object-contain z-30 top-[56%] left-[63%] w-16 h-20 md:top-[55.5%] md:left-[83.28%] md:w-[5.83%] md:h-[10.37%]"
                  />
                )}

                {step === 'catSpinning' && (
                  <motion.img
                    key="spinning-cat"
                    src={rollingCat}
                    alt="Spinning Cat"
                    initial={{ left: '75%', scale: 1, opacity: 1, rotate: 0 }}
                    animate={{ left: '15%', rotate: -360 }}
                    exit={{ opacity: 0, scale: 0 }}
                    transition={{
                      left: { duration: 3, ease: 'linear' },
                      rotate: { repeat: Infinity, duration: 0.5, ease: 'linear' },
                    }}
                    className="absolute object-contain z-30 top-[55.5%] w-24 h-24 md:w-[13.33%] md:h-[23.7%]"
                  />
                )}
              </AnimatePresence>

              <motion.div
                className="absolute z-20 cursor-pointer top-[50%] left-[54%] w-32 h-36 md:top-[47.5%] md:left-[79.11%] md:w-[11.98%] md:h-[22.87%]"
                onClick={() => step === 'knocking' && setStep('catPeeking')}
                whileHover={step === 'knocking' ? { scale: 1.05 } : {}}
              >
                <img src={catHouse} alt="Red Farm House" className="w-full h-full object-contain drop-shadow-2xl" />
                {step === 'knocking' && (
                  <motion.div
                    animate={{ y: [0, -10, 0] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                    className="absolute -top-[18%] left-1/2 -translate-x-1/2 bg-white px-3 py-1.5 md:px-4 md:py-2 rounded-full shadow-lg font-bold text-xs md:text-base text-gray-800 whitespace-nowrap"
                  >
                    Knock Knock! ✊
                  </motion.div>
                )}
              </motion.div>
            </div>
          )}

          {step === 'partyRevealed' && (
            <div key="party" className="absolute inset-0 z-40 overflow-hidden pointer-events-auto">
              {balloons.map((b) => (
                <motion.div
                  key={`balloon-${b.id}`}
                  initial={{ y: '100vh', x: b.x, opacity: 0 }}
                  animate={{ y: '-20vh', opacity: 1 }}
                  transition={{
                    duration: b.duration,
                    ease: 'easeOut',
                    repeat: Infinity,
                    delay: b.delay,
                  }}
                  className="absolute text-5xl md:text-8xl pointer-events-none z-10"
                >
                  🎈
                </motion.div>
              ))}

              <motion.img
                src={surpriseCat}
                alt="Surprise Cat"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                className="absolute object-contain z-50 drop-shadow-2xl bottom-[18%] left-[8%] w-[26%] md:bottom-[15.26%] md:left-[25%] md:w-[15%] h-auto"
              />

              <motion.img
                src={birthdayCake}
                alt="Birthday Cake"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.5, type: 'spring' }}
                className="absolute -translate-x-1/2 object-contain z-40 drop-shadow-xl bottom-[10%] left-1/2 w-[52%] md:bottom-[7.63%] md:w-[32%] h-auto"
              />

              <motion.h1
                initial={{ y: '-20vh', opacity: 0, x: '-50%' }}
                animate={{ y: 0, opacity: 1, x: '-50%' }}
                transition={{ type: 'spring', bounce: 0.5, duration: 1.5 }}
                className="absolute top-[16%] md:top-[20%] left-1/2 w-[90%] md:w-auto text-4xl sm:text-6xl md:text-8xl font-black text-white drop-shadow-xl text-center md:whitespace-nowrap leading-tight z-40"
              >
                HAPPY BIRTHDAY <br /> <span className="text-yellow-300">AMUU!</span>
              </motion.h1>

              <motion.img
                src={finalGift}
                alt="Final Gift Portal"
                initial={{ y: '10vh', scale: 0, opacity: 0 }}
                animate={{ y: 0, scale: 1, opacity: 1 }}
                transition={{ delay: 1, type: 'spring' }}
                whileHover={{ scale: 1.15, rotate: -5 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => navigate('/keyhole')}
                className="absolute z-50 cursor-pointer drop-shadow-2xl hover:drop-shadow-[0_0_30px_rgba(255,255,255,0.8)] transition-shadow bottom-[8%] right-[6%] md:right-auto md:bottom-[12.26%] md:left-[16%] w-[22%] md:w-[12%] h-auto"
              />
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
