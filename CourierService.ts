
import { Order, CourierSettings } from './types';

/**
 * Service to handle Courier API integrations.
 * Supports Pathao and SteadFast (State Past) Courier APIs.
 */

// SteadFast API Base URL
const STEADFAST_BASE_URL = 'https://portal.steadfast.com.bd/api/v1';
// Pathao API Base URL (Production)
const PATHAO_BASE_URL = 'https://api-hermes.pathao.com/aladdin/api/v1';

export const CourierService = {
  /**
   * Send Order to SteadFast Courier
   */
  async sendToSteadfast(order: Order, settings: CourierSettings['steadfast']) {
    const fullAddress = `${order.customerAddress}, ${order.customerLocation}, Zip: ${order.customerZipCode}`;

    // SIMULATION MODE: If credentials are missing, perform a mock dispatch for demo purposes
    if (!settings.apiKey || !settings.secretKey) {
        console.warn("SteadFast: Missing credentials. Simulation mode active.");
        await new Promise(resolve => setTimeout(resolve, 1500)); 
        return {
            consignment_id: `STF-${Math.floor(Math.random() * 100000)}`,
            status: 'success',
            message: "Order placed successfully (Simulation)"
        };
    }

    const payload = {
      invoice: order.id,
      recipient_name: order.customerName,
      recipient_phone: order.customerPhone,
      recipient_address: fullAddress,
      cod_amount: order.totalPrice,
      note: 'Order from EliteCommerce'
    };

    const fetchWithRetry = async (retries = 2, delay = 1000): Promise<any> => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

        const response = await fetch(`${STEADFAST_BASE_URL}/create_order`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Api-Key': settings.apiKey,
            'Secret-Key': settings.secretKey
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Failed to create order in SteadFast');
        }

        return data;
      } catch (error: any) {
        if (retries > 0 && error.name !== 'AbortError') {
          console.warn(`SteadFast API failed, retrying... (${retries} left)`);
          await new Promise(res => setTimeout(res, delay));
          return fetchWithRetry(retries - 1, delay * 2);
        }
        throw error;
      }
    };

    try {
      return await fetchWithRetry();
    } catch (error) {
      console.error('SteadFast API Final Error:', error);
      throw error;
    }
  },

  /**
   * Send Order to Pathao Courier
   */
  async sendToPathao(order: Order, settings: CourierSettings['pathao']) {
    const fullAddress = `${order.customerAddress}, ${order.customerLocation}, Zip: ${order.customerZipCode}`;

    // SIMULATION MODE: If credentials are missing, perform a mock dispatch for demo purposes
    if (!settings.clientId || !settings.clientSecret) {
        console.warn("Pathao: Missing credentials. Simulation mode active.");
        await new Promise(resolve => setTimeout(resolve, 1500)); 
        return {
            consignment_id: `PTH-${Math.floor(Math.random() * 100000)}`,
            message: "Order placed successfully (Simulation)"
        };
    }

    const fetchWithRetry = async (url: string, options: any, retries = 2, delay = 1000): Promise<any> => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000); // 12s timeout

        const response = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timeoutId);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || `API Error: ${response.status}`);
        }
        return data;
      } catch (error: any) {
        if (retries > 0 && error.name !== 'AbortError') {
          console.warn(`Pathao API call failed, retrying... (${retries} left)`);
          await new Promise(res => setTimeout(res, delay));
          return fetchWithRetry(url, options, retries - 1, delay * 2);
        }
        throw error;
      }
    };

    try {
      // Step 1: Get Access Token
      const tokenData = await fetchWithRetry(`${PATHAO_BASE_URL}/issue-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          username: settings.username,
          password: settings.password,
          grant_type: 'password'
        })
      });

      if (!tokenData.access_token) {
        throw new Error('Failed to obtain access token from Pathao');
      }

      const accessToken = tokenData.access_token;

      // Step 2: Create Order
      const orderPayload = {
        store_id: settings.storeId,
        merchant_order_id: order.id,
        recipient_name: order.customerName,
        recipient_phone: order.customerPhone,
        recipient_address: fullAddress,
        recipient_city: 1, 
        recipient_zone: 1, 
        amount_to_collect: order.totalPrice,
        item_type: 2, 
        delivery_type: 48, 
        item_quantity: 1,
        item_weight: 0.5,
      };

      return await fetchWithRetry(`${PATHAO_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(orderPayload)
      });
    } catch (error) {
      console.error('Pathao API Final Error:', error);
      throw error;
    }
  }
};
