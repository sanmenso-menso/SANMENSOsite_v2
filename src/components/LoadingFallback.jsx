import React from 'react';
import { NUMUNUMU_TEXT } from '../NumunumuContext';

const LoadingFallback = ({ isNumunumuMode = false }) => (
    <div className="min-h-screen flex items-center justify-center px-4" role="status" aria-live="polite">
        <span className="bg-black text-[#FFD700] border-2 border-white px-4 py-2 font-mono font-bold">
            {isNumunumuMode ? NUMUNUMU_TEXT : 'LOADING...'}
        </span>
    </div>
);

export default LoadingFallback;
