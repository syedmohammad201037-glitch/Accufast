import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  Key, 
  Code2, 
  Plus, 
  Trash2, 
  Copy, 
  Check, 
  Globe, 
  ShieldCheck, 
  Zap, 
  Webhook, 
  Terminal, 
  ExternalLink,
  Lock,
  RefreshCw
} from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { ApiKeyItem, WebhookConfig } from '../../types';
import { format } from 'date-fns';
import { cn, toDate, generateSecureId } from '../../lib/utils';

export default function DeveloperSettings() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookConfig[]>([]);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // New API Key Modal
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [keyScope, setKeyScope] = useState<'read_only' | 'full_access' | 'pos_only'>('read_only');

  // New Webhook Modal
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookEvents, setWebhookEvents] = useState<string[]>(['sale.created', 'stock.adjusted']);

  useEffect(() => {
    if (!tenant?.id) return;

    // Fetch API Keys
    const keysQ = query(collection(db, 'tenants', tenant.id, 'api_keys'));
    const unsubKeys = onSnapshot(keysQ, (snap) => {
      const list: ApiKeyItem[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ApiKeyItem);
      });
      setApiKeys(list);
    });

    // Fetch Webhooks
    const hookQ = query(collection(db, 'tenants', tenant.id, 'webhooks'));
    const unsubHooks = onSnapshot(hookQ, (snap) => {
      const list: WebhookConfig[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as WebhookConfig);
      });
      setWebhooks(list);
    });

    return () => {
      unsubKeys();
      unsubHooks();
    };
  }, [tenant?.id]);

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;
    if (!keyName) return;

    try {
      const generatedRawKey = `acc_live_${generateSecureId(32)}`;
      const prefix = generatedRawKey.slice(0, 12) + '...';

      await addDoc(collection(db, 'tenants', tenant.id, 'api_keys'), {
        name: keyName,
        keyPrefix: prefix,
        secretKey: generatedRawKey,
        scopes: keyScope === 'full_access' 
          ? ['read:all', 'write:all'] 
          : keyScope === 'pos_only' 
          ? ['read:inventory', 'write:sales'] 
          : ['read:all'],
        createdBy: user.name || user.email || 'Admin',
        status: 'active',
        createdAt: serverTimestamp()
      });

      addToast?.('API Key generated successfully.', 'success');
      setShowKeyModal(false);
      setKeyName('');
    } catch (err: any) {
      addToast?.(`Error creating API key: ${err.message}`, 'error');
    }
  };

  const handleRevokeKey = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Revoke and delete this API Key? Any integrated clients will lose access immediately.', 'Revoke API Key', true)) {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'api_keys', id));
      addToast?.('API Key revoked.', 'info');
    }
  };

  const handleCopyKey = (keyString: string, id: string) => {
    navigator.clipboard.writeText(keyString);
    setCopiedKeyId(id);
    addToast?.('API Key copied to clipboard.', 'success');
    setTimeout(() => setCopiedKeyId(null), 2500);
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!webhookUrl) return;

    try {
      const secret = `whsec_${generateSecureId(32)}`;
      await addDoc(collection(db, 'tenants', tenant.id, 'webhooks'), {
        url: webhookUrl,
        secret,
        events: webhookEvents,
        isActive: true,
        createdAt: serverTimestamp()
      });

      addToast?.('Webhook endpoint configured.', 'success');
      setShowWebhookModal(false);
      setWebhookUrl('');
    } catch (err: any) {
      addToast?.(`Error creating webhook: ${err.message}`, 'error');
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Are you sure you want to remove this webhook endpoint?', 'Remove Webhook', true)) {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'webhooks', id));
      addToast?.('Webhook removed.', 'info');
    }
  };

  const toggleWebhookEvent = (ev: string) => {
    setWebhookEvents(prev => 
      prev.includes(ev) ? prev.filter(e => e !== ev) : [...prev, ev]
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Section 1: Developer API Keys */}
      <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-text-main font-display">
                Enterprise REST API Keys
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Authenticate external eCommerce platforms, third-party apps, or custom POS hardware.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Generate New API Key</span>
          </button>
        </div>

        {/* Keys Table */}
        <div className="border border-border-subtle rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Key Name</th>
                <th className="px-4 py-3">API Token Secret</th>
                <th className="px-4 py-3">Scopes & Permissions</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {apiKeys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-muted">
                    No active API keys found. Generate a key to connect external systems.
                  </td>
                </tr>
              ) : (
                apiKeys.map(k => (
                  <tr key={k.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-semibold">{k.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      <div className="flex items-center gap-2">
                        <span className="bg-bg-alt px-2 py-1 rounded border border-border-subtle text-text-muted">
                          {k.secretKey ? `${k.secretKey.slice(0, 16)}••••••••` : k.keyPrefix}
                        </span>
                        {k.secretKey && (
                          <button
                            type="button"
                            onClick={() => handleCopyKey(k.secretKey, k.id)}
                            className="p-1 hover:bg-bg-alt text-brand-primary rounded cursor-pointer"
                            title="Copy full key"
                          >
                            {copiedKeyId === k.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {k.scopes?.map(s => (
                          <span key={s} className="px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded text-[10px] font-mono">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {k.createdAt ? format(toDate(k.createdAt), 'MMM dd, yyyy') : 'Recent'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(k.id)}
                        className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        title="Revoke Key"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Real-time Webhooks */}
      <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-500/10 text-purple-600 rounded-xl">
              <Webhook className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-text-main font-display">
                Real-Time Event Webhooks
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Dispatch signed JSON payloads to your servers whenever sales, inventory adjustments, or ledger entries post.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowWebhookModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white hover:bg-purple-700 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Webhook Endpoint</span>
          </button>
        </div>

        {/* Webhooks Table */}
        <div className="border border-border-subtle rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Payload URL</th>
                <th className="px-4 py-3">Subscribed Event Triggers</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {webhooks.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-text-muted">
                    No webhooks configured yet.
                  </td>
                </tr>
              ) : (
                webhooks.map(w => (
                  <tr key={w.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-brand-primary truncate max-w-xs">
                      {w.url}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {w.events?.map(e => (
                          <span key={e} className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded text-[10px] font-mono">
                            {e}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                        Active
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteWebhook(w.id)}
                        className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: REST API Quick Reference */}
      <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-brand-primary" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
            cURL Request Sample
          </h3>
        </div>

        <div className="bg-neutral-900 text-neutral-200 p-4 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed">
          <code>
            curl -X GET "https://api.accufast.app/v1/inventory/products" \<br />
            &nbsp;&nbsp;-H "Authorization: Bearer acc_live_sample_token..." \<br />
            &nbsp;&nbsp;-H "X-Tenant-ID: {tenant?.id || 'TENANT_ID'}" \<br />
            &nbsp;&nbsp;-H "Content-Type: application/json"
          </code>
        </div>
      </section>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Generate New API Key</h2>

            <form onSubmit={handleGenerateKey} className="space-y-3 text-xs">
              <div>
                <label className="block text-text-muted font-medium mb-1">Key Name / Integration Label *</label>
                <input
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="e.g. Shopify Store Connector / Mobile App"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Access Scope</label>
                <select
                  value={keyScope}
                  onChange={(e) => setKeyScope(e.target.value as any)}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                >
                  <option value="read_only">Read-Only (Analytics & Catalog sync)</option>
                  <option value="pos_only">POS Terminal (Read inventory + post sales)</option>
                  <option value="full_access">Full Access (Read & Write all ERP modules)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Create Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Webhook Modal */}
      {showWebhookModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Configure Webhook Endpoint</h2>

            <form onSubmit={handleSaveWebhook} className="space-y-3 text-xs">
              <div>
                <label className="block text-text-muted font-medium mb-1">HTTPS Payload URL *</label>
                <input
                  type="url"
                  required
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://api.yourdomain.com/webhooks/accufast"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1.5">Subscribed Events</label>
                <div className="space-y-1.5 bg-bg-alt p-3 rounded-lg border border-border-subtle">
                  {[
                    { id: 'sale.created', label: 'Sale Completed / POS Invoice' },
                    { id: 'sale.voided', label: 'Sale Voided / Refunded' },
                    { id: 'purchase.posted', label: 'Purchase Bill Received' },
                    { id: 'stock.adjusted', label: 'Stock Count / Write-off' },
                    { id: 'payroll.disbursed', label: 'Salary Run Processed' },
                    { id: 'approval.approved', label: 'Approval Status Changed' }
                  ].map(item => (
                    <label key={item.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={webhookEvents.includes(item.id)}
                        onChange={() => toggleWebhookEvent(item.id)}
                        className="rounded border-border-subtle text-purple-600 focus:ring-0 cursor-pointer"
                      />
                      <span className="text-text-main font-medium">{item.label}</span>
                      <span className="font-mono text-[10px] text-text-muted">({item.id})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowWebhookModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 text-white hover:bg-purple-700 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Webhook
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
