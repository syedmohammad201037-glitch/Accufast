import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  FolderArchive, 
  Plus, 
  FileText, 
  Download, 
  Trash2, 
  Search, 
  Filter, 
  Tag, 
  FileCode, 
  FileSpreadsheet, 
  Paperclip, 
  UploadCloud, 
  ExternalLink,
  ShieldCheck,
  Building2,
  Users
} from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { DocumentItem } from '../../types';
import { format } from 'date-fns';
import { cn, toDate } from '../../lib/utils';

export default function Documents() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Form states
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentItem['category']>('invoice');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [linkedType, setLinkedType] = useState<DocumentItem['linkedEntityType']>('customer');
  const [linkedName, setLinkedName] = useState('');

  useEffect(() => {
    if (!tenant?.id) return;
    const q = query(collection(db, 'tenants', tenant.id, 'documents'));
    const unsub = onSnapshot(q, (snap) => {
      const list: DocumentItem[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as DocumentItem);
      });
      setDocuments(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });

    return () => unsub();
  }, [tenant?.id]);

  const filteredDocuments = useMemo(() => {
    return documents.filter(d => {
      const matchCat = selectedCategory === 'all' || d.category === selectedCategory;
      const matchQuery = !searchQuery || 
        d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.linkedEntityName && d.linkedEntityName.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCat && matchQuery;
    });
  }, [documents, selectedCategory, searchQuery]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setDocFileName(file.name);
      if (!docTitle) setDocTitle(file.name.replace(/\.[^/.]+$/, ''));

      const reader = new FileReader();
      reader.onload = () => {
        setDocFileUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;
    if (!docTitle) {
      addToast?.('Please specify a document title.', 'error');
      return;
    }

    try {
      await addDoc(collection(db, 'tenants', tenant.id, 'documents'), {
        title: docTitle,
        fileName: docFileName || `${docTitle}.pdf`,
        fileSize: 1024 * 45, // Sample 45KB
        fileType: 'application/pdf',
        fileUrl: docFileUrl || '#',
        category: docCategory,
        linkedEntityType: linkedType,
        linkedEntityName: linkedName,
        notes: docNotes,
        uploadedBy: user.name || user.email || 'Admin',
        createdAt: serverTimestamp()
      });

      addToast?.('Document archived successfully.', 'success');
      setShowUploadModal(false);
      setDocTitle('');
      setDocFileName('');
      setDocFileUrl('');
      setDocNotes('');
      setLinkedName('');
    } catch (err: any) {
      addToast?.(`Error saving document: ${err.message}`, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Are you sure you want to delete this document?', 'Delete Document', true)) {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'documents', id));
      addToast?.('Document deleted.', 'info');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <FolderArchive className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Document Management & Transaction Attachments
            </h1>

          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowUploadModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
        >
          <UploadCloud className="w-4 h-4" />
          <span>Upload Document</span>
        </button>
      </div>

      {/* Control Strip */}
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'invoice', 'bill', 'receipt', 'contract', 'tax', 'identity'] as const).map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer",
                selectedCategory === cat 
                  ? "bg-brand-primary text-white shadow-xs" 
                  : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
              )}
            >
              {cat === 'all' ? 'All Files' : cat}
            </button>
          ))}
        </div>

        <div className="relative flex-1 md:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            placeholder="Search document title, entity..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle pl-9 pr-3 py-1.5 rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {/* Documents List Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-border-subtle bg-bg-alt/40 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="py-3 px-4">Document</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Linked To</th>
                <th className="py-3 px-4">Uploaded By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/50 text-xs">
              {filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-text-muted">
                    <FolderArchive className="w-10 h-10 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No documents uploaded</p>
                  </td>
                </tr>
              ) : (
                filteredDocuments.map(doc => (
                  <tr key={doc.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-text-main truncate max-w-[260px]" title={doc.title}>
                            {doc.title}
                          </p>
                          <p className="text-[11px] text-text-muted font-mono truncate max-w-[260px]">{doc.fileName}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 bg-bg-alt text-text-muted rounded text-[10px] font-semibold uppercase tracking-wider border border-border-subtle">
                        {doc.category}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {doc.linkedEntityName ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-text-main bg-bg-alt/60 px-2 py-0.5 rounded-md">
                          <Paperclip className="w-3 h-3 text-brand-primary shrink-0" />
                          <span className="truncate max-w-[180px]">{doc.linkedEntityName}</span>
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-text-muted">
                      {doc.uploadedBy || 'System'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {doc.fileUrl && doc.fileUrl !== '#' ? (
                          <a
                            href={doc.fileUrl}
                            download={doc.fileName}
                            className="p-1.5 hover:bg-bg-alt text-brand-primary rounded-lg transition-colors cursor-pointer"
                            title="Download"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleDelete(doc.id)}
                          className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">Upload Document to Archive</h2>

            <form onSubmit={handleSaveDocument} className="space-y-3 text-xs">
              <div>
                <label className="block text-text-muted font-medium mb-1">Select File *</label>
                <input
                  type="file"
                  onChange={handleFileUpload}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-primary file:text-white hover:file:bg-brand-primary/90 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Sales Tax Exemption Certificate 2026"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Category</label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="invoice">Customer Invoice</option>
                    <option value="bill">Supplier Bill</option>
                    <option value="receipt">Payment Receipt</option>
                    <option value="contract">Legal Agreement</option>
                    <option value="tax">Tax Certificate</option>
                    <option value="identity">ID Card / Passport</option>
                    <option value="general">General File</option>
                  </select>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Linked Entity Type</label>
                  <select
                    value={linkedType}
                    onChange={(e) => setLinkedType(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="customer">Customer</option>
                    <option value="supplier">Supplier</option>
                    <option value="product">Product</option>
                    <option value="sale">Sales Invoice</option>
                    <option value="purchase">Purchase Bill</option>
                    <option value="journal">Journal Voucher</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Linked Party / Reference Name</label>
                <input
                  type="text"
                  value={linkedName}
                  onChange={(e) => setLinkedName(e.target.value)}
                  placeholder="e.g. Ali Traders / INV-1002"
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Notes & Tags</label>
                <textarea
                  rows={2}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Additional context or remarks..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Document
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
