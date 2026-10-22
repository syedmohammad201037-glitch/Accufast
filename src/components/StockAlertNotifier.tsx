import { useEffect, useRef } from 'react';
import { useInventoryStore } from '../store/useInventoryStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useAuthStore } from '../store/useAuthStore';
import { toDate } from '../lib/utils';

export default function StockAlertNotifier() {
  const { products } = useInventoryStore();
  const { sendNotification } = useRealtimeStore();
  const { tenant } = useAuthStore();
  const notifiedProductIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!tenant?.id || products.length === 0) return;

    // Check for low stock items
    const now = Date.now();
    const existingNotifications = useRealtimeStore.getState().notifications;

    products.forEach(product => {
      const minThreshold = Number(product.minStock);
      const currentStock = Number(product.stockLevel);

      if (minThreshold > 0 && currentStock <= minThreshold) {
        // Prevent duplicate notifications in current session
        const sessionKey = `notified_stock_${tenant.id}_${product.id}`;
        const lastSessionAlert = sessionStorage.getItem(sessionKey);
        
        if (lastSessionAlert && (now - Number(lastSessionAlert)) < 86400000) { // 24 hours
          return;
        }

        if (!notifiedProductIds.current.has(product.id)) {
          // Check if an unread or recent (< 12 hours) notification for this product exists
          const hasRecentNotification = existingNotifications.some(n => {
            if (n.type !== 'inventory_low' || !n.message.includes(product.name)) {
              return false;
            }
            const notifTime = toDate(n.timestamp).getTime();
            return (now - notifTime) < 43200000; // 12 hours
          });

          if (!hasRecentNotification) {
            sendNotification(tenant.id, {
              type: 'inventory_low',
              title: 'Low Stock Alert',
              message: `${product.name} is low on stock (${currentStock} remaining). Reorder threshold is ${minThreshold}.`,
              readBy: []
            });
            notifiedProductIds.current.add(product.id);
            try {
              sessionStorage.setItem(sessionKey, String(now));
            } catch (e) {
              // ignore storage quota error
            }
          }
        }
      } else {
        // If stock level is restored above threshold, clear the flag
        notifiedProductIds.current.delete(product.id);
        try {
          sessionStorage.removeItem(`notified_stock_${tenant.id}_${product.id}`);
        } catch (e) {
          // ignore
        }
      }
    });
  }, [products, tenant?.id, sendNotification]);

  return null;
}

