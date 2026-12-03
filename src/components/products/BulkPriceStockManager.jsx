import React, { useMemo, useState, useEffect } from 'react';
import {
  Search,
  Save,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Loader2
} from 'lucide-react';
import { bulkUpdateAdminProductsPricingStock } from '../../services/adminApi';
import { getProductStockStatus, getStockStatusClass } from '../../utils/productStock';

const PAGE_SIZE = 20;

const getProductId = product => String(product._id || product.id || product.slug || '');

const buildInitialRow = product => {
  const regular = product.originalPrice ?? (product.price != null ? product.price : '');
  const discount =
    product.discountPrice != null && Number(product.discountPrice) > 0
      ? product.discountPrice
      : '';
  const stock = product.stock != null ? product.stock : 0;

  return {
    regularPrice: regular === '' || regular === null ? '' : String(regular),
    discountPrice: discount === '' || discount === null ? '' : String(discount),
    stock: String(stock)
  };
};

const computeDiscountPercentage = (regularStr, discountStr) => {
  const reg = Number(regularStr);
  const disc = Number(discountStr);
  if (
    regularStr === '' ||
    discountStr === '' ||
    !Number.isFinite(reg) ||
    !Number.isFinite(disc) ||
    reg <= 0 ||
    disc <= 0 ||
    disc >= reg
  ) {
    return null;
  }
  return Math.round(((reg - disc) / reg) * 100);
};

const validateRow = row => {
  if (row.regularPrice !== '') {
    const reg = Number(row.regularPrice);
    if (!Number.isFinite(reg) || reg < 0) {
      return 'Regular price must be 0 or greater';
    }
  }

  if (row.discountPrice !== '') {
    const disc = Number(row.discountPrice);
    if (!Number.isFinite(disc) || disc < 0) {
      return 'Discount price must be 0 or greater';
    }
    const reg = Number(row.regularPrice);
    if (row.regularPrice === '' || !Number.isFinite(reg) || reg <= 0) {
      return 'Enter a regular price greater than 0 before setting a discount price';
    }
    if (disc >= reg) {
      return 'Discount price must be less than regular price';
    }
  }

  if (row.stock === '') {
    return 'Stock quantity is required';
  }
  const stockNum = Number(row.stock);
  if (!Number.isInteger(stockNum) || stockNum < 0) {
    return 'Stock must be a non-negative whole number';
  }

  return null;
};

export default function BulkPriceStockManager({ products = [], onProductsUpdated }) {
  const [drafts, setDrafts] = useState({});
  const [savedIds, setSavedIds] = useState({});
  const [savingRowId, setSavingRowId] = useState('');
  const [savingAll, setSavingAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [banner, setBanner] = useState(null);

  // Sync drafts when products list changes, preserving any unsaved edits
  useEffect(() => {
    setDrafts(prev => {
      const next = {};
      for (const product of products) {
        const id = getProductId(product);
        if (!id) continue;
        next[id] = prev[id] || buildInitialRow(product);
      }
      return next;
    });
  }, [products]);

  const initialMap = useMemo(() => {
    const map = {};
    for (const product of products) {
      const id = getProductId(product);
      if (id) map[id] = buildInitialRow(product);
    }
    return map;
  }, [products]);

  const isRowDirty = id => {
    const draft = drafts[id];
    const initial = initialMap[id];
    if (!draft || !initial) return false;
    return (
      draft.regularPrice !== initial.regularPrice ||
      draft.discountPrice !== initial.discountPrice ||
      draft.stock !== initial.stock
    );
  };

  const dirtyIds = useMemo(
    () => products.map(getProductId).filter(id => id && isRowDirty(id)),
    [products, drafts, initialMap]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(p => {
      const name = (p.name || '').toLowerCase();
      const sku = (p.sku || '').toLowerCase();
      const category = (p.category || '').toLowerCase();
      return name.includes(q) || sku.includes(q) || category.includes(q);
    });
  }, [products, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleFieldChange = (id, field, value) => {
    setBanner(null);
    setSavedIds(prev => {
      if (!prev[id]) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    setDrafts(prev => ({
      ...prev,
      [id]: {
        ...(prev[id] || { regularPrice: '', discountPrice: '', stock: '0' }),
        [field]: value
      }
    }));
  };

  const buildPayloadItem = id => {
    const draft = drafts[id];
    return {
      id,
      regularPrice: draft.regularPrice === '' ? null : Number(draft.regularPrice),
      discountPrice: draft.discountPrice === '' ? null : Number(draft.discountPrice),
      stock: Number(draft.stock)
    };
  };

  const saveSingleRow = async id => {
    const draft = drafts[id];
    const validationError = validateRow(draft);
    if (validationError) {
      setBanner({ type: 'error', message: validationError });
      return;
    }

    setSavingRowId(id);
    setBanner(null);
    try {
      const result = await bulkUpdateAdminProductsPricingStock([buildPayloadItem(id)]);
      if (result?.products?.length > 0 && onProductsUpdated) {
        onProductsUpdated(result.products);
      }
      setDrafts(prev => {
        const updatedProd = result?.products?.[0];
        return updatedProd ? { ...prev, [id]: buildInitialRow(updatedProd) } : prev;
      });
      setSavedIds(prev => ({ ...prev, [id]: true }));
      setBanner({ type: 'success', message: 'Product price and stock saved.' });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.message || err.message || 'Failed to save product'
      });
    } finally {
      setSavingRowId('');
    }
  };

  const saveAllDirty = async () => {
    if (dirtyIds.length === 0) return;

    for (const id of dirtyIds) {
      const err = validateRow(drafts[id]);
      if (err) {
        const prod = products.find(p => getProductId(p) === id);
        setBanner({
          type: 'error',
          message: `${prod?.name || 'Product'}: ${err}`
        });
        return;
      }
    }

    setSavingAll(true);
    setBanner(null);
    try {
      const items = dirtyIds.map(buildPayloadItem);
      const result = await bulkUpdateAdminProductsPricingStock(items);
      const updatedList = result?.products || [];

      if (updatedList.length > 0 && onProductsUpdated) {
        onProductsUpdated(updatedList);
      }

      setDrafts(prev => {
        const next = { ...prev };
        for (const prod of updatedList) {
          const pid = getProductId(prod);
          if (pid) next[pid] = buildInitialRow(prod);
        }
        return next;
      });

      const nextSaved = {};
      for (const prod of updatedList) {
        const pid = getProductId(prod);
        if (pid) nextSaved[pid] = true;
      }
      setSavedIds(prev => ({ ...prev, ...nextSaved }));

      if (result?.errors?.length > 0) {
        setBanner({
          type: 'error',
          message: `Updated ${result.updatedCount} products, but ${result.errors.length} failed: ${result.errors[0].message}`
        });
      } else {
        setBanner({
          type: 'success',
          message: `Successfully updated ${result.updatedCount} product${result.updatedCount === 1 ? '' : 's'}.`
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err?.response?.data?.message || err.message || 'Bulk update failed'
      });
    } finally {
      setSavingAll(false);
    }
  };

  const discardAll = () => {
    setDrafts(initialMap);
    setBanner(null);
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg shadow-sm overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-[#F8FAFC]">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search products by name, SKU, category..."
            className="w-full h-[38px] pl-9 pr-3 bg-white border border-[#E2E8F0] rounded-md text-[13.5px] text-[#1E293B] focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {dirtyIds.length > 0 && (
            <span className="px-2.5 py-1 rounded-full text-[12px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
              {dirtyIds.length} unsaved change{dirtyIds.length === 1 ? '' : 's'}
            </span>
          )}

          {dirtyIds.length > 0 && (
            <button
              type="button"
              onClick={discardAll}
              disabled={savingAll}
              className="h-[38px] px-3.5 bg-white hover:bg-slate-50 text-[#475569] border border-[#E2E8F0] rounded-md text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Discard</span>
            </button>
          )}

          <button
            type="button"
            onClick={saveAllDirty}
            disabled={dirtyIds.length === 0 || savingAll}
            className="h-[38px] px-4 bg-[#B8862D] hover:bg-[#9c7126] text-white rounded-md text-[13.5px] font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {savingAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savingAll ? 'Saving...' : 'Save All Changes'}</span>
          </button>
        </div>
      </div>

      {/* Notification Banner */}
      {banner && (
        <div
          className={`px-4 py-3 text-[13.5px] flex items-center gap-2 border-b ${
            banner.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{banner.message}</span>
        </div>
      )}

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold uppercase tracking-wider text-[#64748B]">
              <th className="py-3 px-4">Product Name</th>
              <th className="py-3 px-3 text-right">Regular Price (₹)</th>
              <th className="py-3 px-3 text-right">Discount Price (₹)</th>
              <th className="py-3 px-3 text-center">Discount %</th>
              <th className="py-3 px-3 text-right">Stock</th>
              <th className="py-3 px-3">Stock Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-[13.5px]">
            {paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[#64748B]">
                  No products found matching your search.
                </td>
              </tr>
            ) : (
              paginatedProducts.map(product => {
                const id = getProductId(product);
                const draft = drafts[id] || buildInitialRow(product);
                const dirty = isRowDirty(id);
                const rowError = dirty ? validateRow(draft) : null;
                const discountPct = computeDiscountPercentage(
                  draft.regularPrice,
                  draft.discountPrice
                );
                const stockNum =
                  draft.stock !== '' && Number.isInteger(Number(draft.stock))
                    ? Number(draft.stock)
                    : 0;
                const stockStatus = getProductStockStatus(stockNum);
                const stockClass = getStockStatusClass(stockStatus);
                const isSaving = savingRowId === id;

                return (
                  <tr
                    key={id}
                    className={`transition-colors ${
                      dirty ? 'bg-amber-50/40' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="py-3 px-4 min-w-[220px]">
                      <div className="font-semibold text-[#0F172A]">{product.name}</div>
                      <div className="text-[12px] text-[#64748B] flex items-center gap-2 mt-0.5">
                        {product.sku && <span>SKU: {product.sku}</span>}
                        {product.category && <span>• {product.category}</span>}
                      </div>
                      {rowError && (
                        <div className="text-[11.5px] text-red-600 mt-1">{rowError}</div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.regularPrice}
                        onChange={e => handleFieldChange(id, 'regularPrice', e.target.value)}
                        placeholder="0"
                        className="w-28 h-[34px] px-2.5 text-right bg-white border border-[#CBD5E1] rounded text-[13.5px] text-[#0F172A] focus:outline-none focus:border-[#B8862D]"
                      />
                    </td>

                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.discountPrice}
                        onChange={e => handleFieldChange(id, 'discountPrice', e.target.value)}
                        placeholder="—"
                        className="w-28 h-[34px] px-2.5 text-right bg-white border border-[#CBD5E1] rounded text-[13.5px] text-[#0F172A] focus:outline-none focus:border-[#B8862D]"
                      />
                    </td>

                    <td className="py-3 px-3 text-center">
                      {discountPct !== null ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {discountPct}% OFF
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={draft.stock}
                        onChange={e => handleFieldChange(id, 'stock', e.target.value)}
                        className="w-24 h-[34px] px-2.5 text-right bg-white border border-[#CBD5E1] rounded text-[13.5px] text-[#0F172A] focus:outline-none focus:border-[#B8862D]"
                      />
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium ${stockClass}`}
                      >
                        {stockStatus}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {dirty ? (
                          <span className="text-[11.5px] font-medium text-amber-700">
                            Unsaved
                          </span>
                        ) : savedIds[id] ? (
                          <span className="text-[11.5px] font-medium text-emerald-700">
                            Saved
                          </span>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => saveSingleRow(id)}
                          disabled={!dirty || Boolean(rowError) || isSaving || savingAll}
                          className="h-[32px] px-3 bg-[#0F172A] hover:bg-[#1E293B] text-white rounded text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {isSaving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          <span>Save</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-[13px] text-[#64748B] bg-[#F8FAFC]">
          <span>
            Showing {(safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length}{' '}
            products
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safePage === 1}
              className="h-8 px-2.5 border border-[#E2E8F0] bg-white rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 font-medium text-[#0F172A]">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage === totalPages}
              className="h-8 px-2.5 border border-[#E2E8F0] bg-white rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
