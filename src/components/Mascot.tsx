import React from 'react';
import { motion } from 'motion/react';
import { Leaf } from 'lucide-react';

interface MascotProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withSpeech?: string;
}

export const Mascot: React.FC<MascotProps> = ({ size = 'md', className = '', withSpeech }) => {
  const sizeClasses = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-20 h-20',
    xl: 'w-32 h-32',
  };

  const leafSizes = {
    xs: 4,
    sm: 6,
    md: 10,
    lg: 16,
    xl: 24,
  };

  return (
    <div className={`relative flex items-center gap-4 ${className}`}>
      <motion.div
        animate={{
          y: [0, -4, 0],
        }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut"
        }}
        className={`relative ${sizeClasses[size]} bg-[#F8F3ED] rounded-[2.5rem] flex items-center justify-center shadow-xl shadow-orange-900/5 border-2 border-[#EADAC7] overflow-visible`}
      >
        {/* Custom SVG Pony based on the Photo */}
        <svg 
          viewBox="0 0 64 64" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
          className="w-[90%] h-[90%]"
        >
          {/* Main Body (Chestnut) */}
          <path d="M15 42C15 32 22 28 32 28C42 28 49 32 49 42V50H15V42Z" fill="#A35638" />
          
          {/* Snout Peeking through */}
          <ellipse cx="32" cy="38" rx="7" ry="5" fill="#E5C1A7" />
          <circle cx="29" cy="38" r="1" fill="#A35638" />
          <circle cx="35" cy="38" r="1" fill="#A35638" />

          {/* Eyes (peeking) */}
          <circle cx="26" cy="32" r="2.5" fill="#1C1917" />
          <circle cx="38" cy="32" r="2.5" fill="#1C1917" />
          <circle cx="27" cy="31" r="1" fill="white" />
          <circle cx="39" cy="31" r="1" fill="white" />

          {/* THE HAIR (Iconic Mane) */}
          {/* Back Mane */}
          <path d="M18 20C18 20 12 40 12 48" stroke="#D17A43" strokeWidth="4" strokeLinecap="round" />
          <path d="M50 20C50 20 54 40 54 48" stroke="#A35638" strokeWidth="4" strokeLinecap="round" />

          {/* Front Fluffy Mane (Chestnut) */}
          <motion.path 
            animate={{ rotate: [-1, 1, -1] }}
            transition={{ duration: 4, repeat: Infinity }}
            d="M20 12C20 12 15 28 15 32C15 36 22 35 32 35C42 35 49 36 49 32C49 28 44 12 44 12C44 12 32 5 20 12Z" 
            fill="#D17A43" 
          />

          {/* THE WHITE STREAK (As requested) */}
          <motion.path 
            animate={{ x: [-0.5, 0.5, -0.5] }}
            transition={{ duration: 4, repeat: Infinity }}
            d="M32 5C32 5 24 15 22 25C21 32 24 35 30 35L34 5H32Z" 
            fill="white" 
          />

          {/* Fringe Details (Strands) */}
          <path d="M25 15L23 28" stroke="#8B4513" strokeWidth="1" strokeLinecap="round" opacity="0.3" />
          <path d="M38 15L40 28" stroke="#8B4513" strokeWidth="1" strokeLinecap="round" opacity="0.3" />

          {/* Small Pony Legs */}
          <rect x="20" y="50" width="6" height="8" rx="2" fill="#8B4513" />
          <rect x="38" y="50" width="6" height="8" rx="2" fill="#8B4513" />
          {/* White socks as in photo */}
          <rect x="20" y="54" width="6" height="4" rx="1" fill="#F8F3ED" />
          <rect x="38" y="54" width="6" height="4" rx="1" fill="#F8F3ED" />
        </svg>
        
        {/* Little Leaf (personality) */}
        <motion.div
          animate={{ rotate: [0, 20, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="absolute -bottom-1 -right-1 bg-green-500 p-1 rounded-full border-2 border-white shadow-sm"
        >
          <Leaf size={leafSizes[size]} className="text-white" />
        </motion.div>

        {/* Subtle Blush */}
        <div className="absolute top-[52%] left-[25%] w-2 h-1 bg-red-200 rounded-full blur-[2px] opacity-40" />
        <div className="absolute top-[52%] right-[25%] w-2 h-1 bg-red-200 rounded-full blur-[2px] opacity-40" />
      </motion.div>

      {withSpeech && (
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          className="bg-white px-4 py-2 rounded-2xl rounded-tl-none border border-gray-100 shadow-sm relative max-w-[200px]"
        >
          <div className="absolute -left-2 top-0 w-2 h-2 bg-white border-l border-t border-gray-100 -rotate-45" />
          <p className="text-xs font-bold text-gray-700 italic select-none">"{withSpeech}"</p>
        </motion.div>
      )}
    </div>
  );
};
