import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { fetchWithAuth } from '../utils/fetchWithAuth';
import { API_BASE } from '../utils/api';

const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const verifyPayment = async () => {
      const sessionId = searchParams.get('session_id');
      
      if (!sessionId) {
        setError('No payment session found');
        setLoading(false);
        return;
      }

      try {
        const response = await fetchWithAuth(`${API_BASE}/verify-payment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({ sessionId })
        });

        if (response.ok) {
          // Payment verified 
          setTimeout(() => {
            navigate('/vault-unlock?subscribed=1');
          }, 2000);
        } else {
          const { error } = await response.json();
          setError(error || 'Payment verification failed');
        }
      } catch (err) {
        console.error('Payment verification error:', err);
        setError('Failed to verify payment');
      } finally {
        setLoading(false);
      }
    };

    verifyPayment();
  }, [searchParams, navigate]);

  if (loading) {
    return (
      <div className="payment-success-container">
        <h2>Verifying Payment...</h2>
        <p>Please wait while we confirm your payment.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="payment-success-container">
        <h2>Payment Verification Failed</h2>
        <p>{error}</p>
        <button onClick={() => navigate('/vault-unlock')}>Go to Vault</button>
      </div>
    );
  }

  return (
    <div className="payment-success-container">
      <h2>Payment Successful!</h2>
      <p>Your premium subscription has been activated.</p>
      {/* <p>Redirecting to unlock your vault...</p> */}
    </div>
  );
};

export default PaymentSuccess;