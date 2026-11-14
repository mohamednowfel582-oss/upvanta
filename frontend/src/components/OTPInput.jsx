import React, { useRef, useEffect } from 'react';

export const OTPInput = ({ value = '', onChange, onComplete, disabled = false, autoFocus = true }) => {
  const inputRefs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus && inputRefs.current[0] && !disabled) {
      inputRefs.current[0].focus();
    }
  }, [autoFocus, disabled]);

  const handleChange = (e, index) => {
    const val = e.target.value;
    const lastChar = val.slice(-1);

    if (val && !/^\d$/.test(lastChar)) {
      return; // Reject non-digit
    }

    const newDigits = [...digits];
    newDigits[index] = lastChar;
    const newOTP = newDigits.join('');

    onChange(newOTP);

    if (lastChar && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOTP.length === 6 && !newOTP.includes('')) {
      onComplete?.(newOTP);
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
        const newDigits = [...digits];
        newDigits[index - 1] = '';
        onChange(newDigits.join(''));
      } else {
        const newDigits = [...digits];
        newDigits[index] = '';
        onChange(newDigits.join(''));
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim();
    const cleanNumbers = pasted.replace(/\D/g, '').slice(0, 6);

    if (cleanNumbers) {
      onChange(cleanNumbers);
      const focusIndex = Math.min(cleanNumbers.length, 5);
      inputRefs.current[focusIndex]?.focus();

      if (cleanNumbers.length === 6) {
        onComplete?.(cleanNumbers);
      }
    }
  };

  return (
    <div className="otp-container" onPaste={handlePaste}>
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => (inputRefs.current[i] = el)}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          value={digits[i] || ''}
          onChange={(e) => handleChange(e, i)}
          onKeyDown={(e) => handleKeyDown(e, i)}
          disabled={disabled}
          className={`otp-box ${digits[i] ? 'filled' : ''}`}
          aria-label={`OTP digit ${i + 1}`}
          autoComplete="one-time-code"
        />
      ))}
    </div>
  );
};
