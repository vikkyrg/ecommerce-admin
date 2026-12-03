import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useOutletContext } from 'react-router-dom';
import {
  Package,
  Plus,
  Search,
  Edit,
  Trash2,
  Upload,
  CheckCircle2,
  X,
  AlertCircle,
  ChevronDown,
  IndianRupee
} from 'lucide-react';
import Topbar from '../components/layout/Topbar';
import BulkPriceStockManager from '../components/products/BulkPriceStockManager';
import {
  fetchAdminProducts,
  fetchAdminProductById,
  fetchAdminCategories,
  fetchAdminBrands,
  createAdminProduct,
  updateAdminProduct,
  updateAdminProductStock,
  deleteAdminProduct
} from '../services/adminApi';
import { getProductStockStatus, getStockStatusClass } from '../utils/productStock';

const verifyPersistedProduct = (product, expected) => {
  const savedDiscountPrice = product.discountPrice == null || Number(product.discountPrice) <= 0
    ? null
    : Number(product.discountPrice);
  const savedDiscountPercentage = product.discountPercentage == null
    ? null
    : Number(product.discountPercentage);
  const savedStock = product.stock == null ? null : Number(product.stock);

  if (
    Number(product.originalPrice ?? product.price) !== Number(expected.originalPrice) ||
    Number(product.price) !== Number(expected.price) ||
    savedDiscountPrice !== expected.discountPrice ||
    savedDiscountPercentage !== expected.discountPercentage ||
    (expected.stock !== undefined && savedStock !== expected.stock) ||
    product.shortDescription !== expected.shortDescription ||
    product.description !== expected.description
  ) {
    throw new Error('The server did not return the saved product price, stock and descriptions. Verify the product API response before proceeding.');
  }
};

export default function ProductManagement() {
  const { toggleMobileMenu } = useOutletContext() || {};
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [showVariationTypeMenu, setShowVariationTypeMenu] = useState(false);
  const [variationMenuDirection, setVariationMenuDirection] = useState('down');
  const variationMenuRef = useRef(null);
  const [optionDrafts, setOptionDrafts] = useState({});

  useEffect(() => {
    if (!showVariationTypeMenu) return;
    const handleClickOutside = e => {
      if (variationMenuRef.current && !variationMenuRef.current.contains(e.target)) {
        setShowVariationTypeMenu(false);
      }
    };
    const handleKeyDown = e => {
      if (e.key === 'Escape') {
        setShowVariationTypeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showVariationTypeMenu]);
  const [selectedStockStatus, setSelectedStockStatus] = useState('All');
  const [viewMode, setViewMode] = useState('catalog'); // 'catalog' | 'bulkPriceStock'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [failedResources, setFailedResources] = useState([]);

  // Product Form Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const initialFormState = {
    name: '',
    category: '',
    brand: '',
    sku: '',
    shortDescription: '',
    description: '',
    applications: '',
    features: '',
    productOverview: '',
    keyFeatures: '',
    applicationsInfo: {
      description: '',
      uses: '',
      instructions: ''
    },
    technicalSpecifications: [],
    shippingReturns: {
      shipping: '',
      delivery: '',
      returns: '',
      warranty: ''
    },
    price: '',
    discountPrice: '',
    discountPercentage: '',
    mrp: '',
    stock: '50',
    size: '',
    weight: '',
    unit: '',
    image: '',
    primaryImage: '',
    additionalImages: [],
    attributes: [],
    variants: [],
    isFeatured: false,
    isBestSeller: false,
    isActive: true
  };

  const [formData, setFormData] = useState(initialFormState);
  const [imagePreview, setImagePreview] = useState('');
  const [additionalPreviews, setAdditionalPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [editingStockId, setEditingStockId] = useState('');
  const [stockDraft, setStockDraft] = useState('');
  const [savingStockId, setSavingStockId] = useState('');
  const [loadingProductId, setLoadingProductId] = useState('');

  const [searchParams] = useSearchParams();

  const loadData = async (retryFailedOnly = false) => {
    const requests = [
      { key: 'products', label: 'Products', load: fetchAdminProducts },
      { key: 'categories', label: 'Categories', load: fetchAdminCategories },
      { key: 'brands', label: 'Brands', load: fetchAdminBrands }
    ];
    const pendingRequests = retryFailedOnly
      ? requests.filter(request => failedResources.includes(request.key))
      : requests;
    if (pendingRequests.length === 0) return;

    try {
      setLoading(true);
      setError('');
      const results = await Promise.allSettled(
        pendingRequests.map(request => request.load())
      );
      const failures = [];

      results.forEach((result, index) => {
        const request = pendingRequests[index];
        if (result.status === 'rejected') {
          failures.push({
            key: request.key,
            message: `${request.label}: ${result.reason?.message || 'Failed to load.'}`
          });
          return;
        }

        if (request.key === 'products') {
          if (Array.isArray(result.value?.products)) {
            setProducts(result.value.products);
          } else {
            failures.push({ key: request.key, message: 'Products: Invalid API response.' });
          }
        } else if (request.key === 'categories') {
          if (Array.isArray(result.value)) {
            setCategories(result.value);
            if (result.value.length > 0 && !formData.category) {
              setFormData(prev => ({
                ...prev,
                category: result.value[0].slug || result.value[0].name
              }));
            }
          } else {
            failures.push({ key: request.key, message: 'Categories: Invalid API response.' });
          }
        } else if (request.key === 'brands') {
          if (Array.isArray(result.value)) {
            setBrands(result.value);
          } else {
            failures.push({ key: request.key, message: 'Brands: Invalid API response.' });
          }
        }
      });

      setFailedResources(failures.map(failure => failure.key));
      setError(failures.map(failure => failure.message).join(' '));
    } catch (err) {
      setFailedResources(pendingRequests.map(request => request.key));
      setError(err.message || 'Failed to load catalog data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (searchParams.get('action') === 'new') {
      openAddModal();
    }
  }, []);

  const openAddModal = () => {
    setEditingProduct(null);
    setFormData({
      ...initialFormState,
      category: categories[0]?.slug || categories[0]?.name || ''
    });
    setImagePreview('');
    setAdditionalPreviews([]);
    setShowModal(true);
  };

  const openEditModal = async productSummary => {
    const productId = String(productSummary._id || productSummary.id || productSummary.sku);
    if (loadingProductId === productId) return;
    setLoadingProductId(productId);
    setError('');

    let prod;
    try {
      prod = await fetchAdminProductById(productId);
    } catch (err) {
      setError(err.message || 'Failed to load product details.');
      setLoadingProductId('');
      return;
    }

    setLoadingProductId('');
    setEditingProduct(prod);
    const regularPrice = prod.originalPrice ?? (prod.price != null && prod.price !== '' ? prod.price : '');
    const savedDiscountPrice = prod.discountPrice ?? prod.offerPrice;
    const hasDiscount = regularPrice !== '' &&
      Number.isFinite(Number(regularPrice)) &&
      Number(regularPrice) > 0 &&
      savedDiscountPrice != null &&
      savedDiscountPrice !== '' &&
      Number.isFinite(Number(savedDiscountPrice)) &&
      Number(savedDiscountPrice) > 0 &&
      Number(savedDiscountPrice) < Number(regularPrice);
    const discountPrice = hasDiscount ? savedDiscountPrice : '';
    const storedDiscountPercentage = Number(prod.discountPercentage);
    const discountPct = hasDiscount
      ? Number.isFinite(storedDiscountPercentage) && storedDiscountPercentage > 0 && storedDiscountPercentage <= 100
        ? storedDiscountPercentage
        : Math.round(((Number(regularPrice) - Number(discountPrice)) / Number(regularPrice)) * 100)
      : '';

    const featuresStr = Array.isArray(prod.features)
      ? prod.features.join('\n')
      : typeof prod.features === 'string'
        ? prod.features
        : '';

    const keyFeaturesStr = Array.isArray(prod.keyFeatures)
      ? prod.keyFeatures.join('\n')
      : typeof prod.keyFeatures === 'string'
        ? prod.keyFeatures
        : featuresStr;

    const usesStr = Array.isArray(prod.applicationsInfo?.uses)
      ? prod.applicationsInfo.uses.join('\n')
      : typeof prod.applicationsInfo?.uses === 'string'
        ? prod.applicationsInfo.uses
        : '';

    // Convert technicalSpecifications or specifications map to array format
    let techSpecs = [];
    if (Array.isArray(prod.technicalSpecifications) && prod.technicalSpecifications.length > 0) {
      techSpecs = prod.technicalSpecifications.map(spec => ({
        name: spec.name || '',
        value: spec.value || ''
      }));
    } else if (prod.specifications && typeof prod.specifications === 'object') {
      techSpecs = Object.entries(prod.specifications).map(([name, value]) => ({
        name,
        value: String(value)
      }));
    }

    setFormData({
      name: prod.name || '',
      category: prod.category || categories[0]?.slug || '',
      brand: prod.brand || '',
      sku: prod.sku || '',
      shortDescription: prod.shortDescription || '',
      description: prod.description || prod.productOverview || '',
      productOverview: prod.productOverview || prod.description || '',
      keyFeatures: keyFeaturesStr,
      applications: prod.applications || prod.applicationsInfo?.description || '',
      applicationsInfo: {
        description: prod.applicationsInfo?.description || prod.applications || '',
        uses: usesStr,
        instructions: prod.applicationsInfo?.instructions || ''
      },
      features: featuresStr,
      technicalSpecifications: techSpecs,
      shippingReturns: {
        shipping: prod.shippingReturns?.shipping || '',
        delivery: prod.shippingReturns?.delivery || '',
        returns: prod.shippingReturns?.returns || '',
        warranty: prod.shippingReturns?.warranty || ''
      },
      price: regularPrice,
      discountPrice: discountPrice,
      discountPercentage: discountPct,
      mrp: prod.mrp ?? '',
      stock: prod.stock ?? '',
      size: prod.size || '',
      weight: prod.weight || '',
      unit: prod.unit || '',
      image: prod.primaryImage || prod.image || '',
      primaryImage: prod.primaryImage || prod.image || '',
      additionalImages: Array.isArray(prod.additionalImages)
        ? prod.additionalImages
        : Array.isArray(prod.productImages)
          ? prod.productImages.filter(img => img && img !== (prod.primaryImage || prod.image))
          : [],
      attributes: Array.isArray(prod.attributes) && prod.attributes.length > 0
        ? prod.attributes.map((attr, idx) => ({
          name: attr.name || 'Custom',
          displayOrder: attr.displayOrder ?? idx,
          options: Array.isArray(attr.options)
            ? attr.options.map(opt => ({
              value: opt.label || opt.value || '',
              colorHex: opt.colorHex || opt.colorCode || '#000000'
            }))
            : []
        }))
        : [],
      variants: Array.isArray(prod.variants) && prod.variants.length > 0
        ? prod.variants
        : [],
      isFeatured: Boolean(prod.isFeatured),
      isBestSeller: Boolean(prod.isBestSeller),
      isActive: prod.isActive !== false
    });
    setImagePreview(prod.primaryImage || prod.image || '');
    setAdditionalPreviews(Array.isArray(prod.additionalImages)
      ? prod.additionalImages
      : Array.isArray(prod.productImages)
        ? prod.productImages.filter(img => img && img !== (prod.primaryImage || prod.image))
        : []
    );
    setShowModal(true);
  };

  // Base64 Image Upload
  const handleImageChange = e => {
    const file = e.target.files[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
      alert('Only JPG, JPEG, PNG, and WebP images are supported.');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      alert('Image file size must be under 8MB.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
      setFormData(prev => ({
        ...prev,
        image: reader.result,
        primaryImage: reader.result
      }));
    };
    reader.readAsDataURL(file);
  };

  // Base64 Multiple Additional Images Upload
  const handleAdditionalImagesChange = e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const validFiles = files.filter(file => {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
        alert(`File ${file.name} is not a supported format (JPG, PNG, WebP only).`);
        return false;
      }
      if (file.size > 8 * 1024 * 1024) {
        alert(`File ${file.name} exceeds 8MB size limit.`);
        return false;
      }
      return true;
    });

    if (!validFiles.length) return;

    let loadedCount = 0;
    const newBase64Images = [];

    validFiles.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        newBase64Images.push(reader.result);
        loadedCount++;
        if (loadedCount === validFiles.length) {
          setAdditionalPreviews(prev => [...prev, ...newBase64Images]);
          setFormData(prev => ({
            ...prev,
            additionalImages: [...(prev.additionalImages || []), ...newBase64Images]
          }));
        }
      };
      reader.readAsDataURL(file);
    });
    // Reset file input value so same files can be re-selected if needed
    e.target.value = '';
  };

  const removeAdditionalImage = indexToRemove => {
    setAdditionalPreviews(prev => prev.filter((_, idx) => idx !== indexToRemove));
    setFormData(prev => ({
      ...prev,
      additionalImages: (prev.additionalImages || []).filter((_, idx) => idx !== indexToRemove)
    }));
  };

  // Technical Specifications helpers
  const addSpecRow = () => {
    setFormData(prev => ({
      ...prev,
      technicalSpecifications: [
        ...(prev.technicalSpecifications || []),
        { name: '', value: '' }
      ]
    }));
  };

  const updateSpecRow = (idx, field, val) => {
    setFormData(prev => {
      const updated = [...(prev.technicalSpecifications || [])];
      updated[idx] = { ...updated[idx], [field]: val };
      return { ...prev, technicalSpecifications: updated };
    });
  };

  const removeSpecRow = idx => {
    setFormData(prev => ({
      ...prev,
      technicalSpecifications: (prev.technicalSpecifications || []).filter((_, i) => i !== idx)
    }));
  };

  // Attribute & Combination Variant helpers
  const ATTRIBUTE_TYPES = ['Colour', 'Size', 'Thickness', 'Weight', 'Length', 'Packaging', 'Material', 'Model', 'Custom'];

  const addAttributeGroup = selectedType => {
    const typeName = selectedType || 'Custom';
    setFormData(prev => ({
      ...prev,
      attributes: [
        ...(prev.attributes || []),
        {
          name: typeName === 'Custom' ? '' : typeName,
          isCustom: typeName === 'Custom',
          displayOrder: (prev.attributes || []).length,
          options: [{ value: '', colorHex: '#000000' }]
        }
      ]
    }));
    setShowVariationTypeMenu(false);
  };

  const updateAttributeType = (attrIdx, selectedType) => {
    setFormData(prev => {
      const updated = [...(prev.attributes || [])];
      if (selectedType === 'Custom') {
        updated[attrIdx] = { ...updated[attrIdx], isCustom: true, name: '' };
      } else {
        updated[attrIdx] = { ...updated[attrIdx], isCustom: false, name: selectedType };
      }
      return { ...prev, attributes: updated };
    });
  };

  const updateCustomAttributeName = (attrIdx, customName) => {
    setFormData(prev => {
      const updated = [...(prev.attributes || [])];
      updated[attrIdx] = { ...updated[attrIdx], name: customName };
      return { ...prev, attributes: updated };
    });
  };

  const deleteAttributeGroup = attrIdx => {
    setFormData(prev => ({
      ...prev,
      attributes: (prev.attributes || []).filter((_, i) => i !== attrIdx)
    }));
  };

  const addAttributeOption = attrIdx => {
    setFormData(prev => {
      const updated = [...(prev.attributes || [])];
      const currentOptions = updated[attrIdx]?.options || [];
      updated[attrIdx] = {
        ...updated[attrIdx],
        options: [...currentOptions, { value: '', colorHex: '#000000' }]
      };
      return { ...prev, attributes: updated };
    });
  };

  const updateAttributeOption = (attrIdx, optIdx, field, val) => {
    setFormData(prev => {
      const updated = [...(prev.attributes || [])];
      const opts = [...(updated[attrIdx]?.options || [])];
      opts[optIdx] = { ...opts[optIdx], [field]: val };
      updated[attrIdx] = { ...updated[attrIdx], options: opts };
      return { ...prev, attributes: updated };
    });
  };

  const removeAttributeOption = (attrIdx, optIdx) => {
    setFormData(prev => {
      const updated = [...(prev.attributes || [])];
      updated[attrIdx] = {
        ...updated[attrIdx],
        options: (updated[attrIdx]?.options || []).filter((_, i) => i !== optIdx)
      };
      return { ...prev, attributes: updated };
    });
  };

  const generateVariations = () => {
    setFormData(prev => {
      const validAttrs = (prev.attributes || [])
        .map(attr => ({
          name: (attr.name || '').trim(),
          options: (attr.options || []).filter(o => (o.value || '').trim() !== '')
        }))
        .filter(attr => attr.name && attr.options.length > 0);

      if (validAttrs.length === 0) {
        return { ...prev, variants: [] };
      }

      // Cartesian product
      let combos = [[]];
      for (const attr of validAttrs) {
        const next = [];
        for (const existing of combos) {
          for (const opt of attr.options) {
            next.push([
              ...existing,
              {
                name: attr.name,
                value: opt.value.trim(),
                colorHex: attr.name.toLowerCase() === 'colour' || attr.name.toLowerCase() === 'color'
                  ? (opt.colorHex || '#000000')
                  : ''
              }
            ]);
          }
        }
        combos = next;
      }

      const existingVariants = prev.variants || [];
      const skuPrefix = (prev.sku || prev.name || 'VAR').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8) || 'VAR';

      const newVariants = combos.map((combo, idx) => {
        const comboKey = combo.map(c => `${c.name.toLowerCase()}:${c.value.toLowerCase()}`).join('|');
        const matched = existingVariants.find(ev => {
          if (Array.isArray(ev.attributes) && ev.attributes.length > 0) {
            const evKey = ev.attributes.map(a => `${(a.name || '').toLowerCase()}:${(a.value || '').toLowerCase()}`).join('|');
            return evKey === comboKey;
          }
          return false;
        });

        const colourAttr = combo.find(c => c.name.toLowerCase() === 'colour' || c.name.toLowerCase() === 'color');
        const comboName = combo.map(c => c.value).join(' / ');

        if (matched) {
          return {
            ...matched,
            name: comboName,
            attributes: combo.map(({ name, value }) => ({ name, value })),
            colorName: colourAttr ? colourAttr.value : (matched.colorName || ''),
            colorHex: colourAttr ? colourAttr.colorHex : (matched.colorHex || '')
          };
        }

        return {
          name: comboName,
          attributes: combo.map(({ name, value }) => ({ name, value })),
          colorName: colourAttr ? colourAttr.value : '',
          colorHex: colourAttr ? colourAttr.colorHex : '',
          price: prev.price !== '' && prev.price != null ? Number(prev.price) : '',
          originalPrice: prev.mrp !== '' && prev.mrp != null ? Number(prev.mrp) : '',
          stock: prev.stock !== '' && prev.stock != null ? Number(prev.stock) : 0,
          sku: `${skuPrefix}-${idx + 1}`,
          isActive: true,
          image: { data: '', contentType: '' }
        };
      });

      return { ...prev, variants: newVariants };
    });
  };

  const updateCombinationRow = (idx, field, val) => {
    setFormData(prev => {
      const updated = [...(prev.variants || [])];
      updated[idx] = { ...updated[idx], [field]: val };
      return { ...prev, variants: updated };
    });
  };

  const removeCombinationRow = idx => {
    setFormData(prev => ({
      ...prev,
      variants: (prev.variants || []).filter((_, i) => i !== idx)
    }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      if (formData.price === '' || formData.price === null || formData.price === undefined) {
        setError('Product Price is required.');
        setSubmitting(false);
        return;
      }
      if (!Number.isFinite(Number(formData.price)) || Number(formData.price) <= 0) {
        setError('Product Price must be a positive number.');
        setSubmitting(false);
        return;
      }
      for (let i = 0; i < (formData.variants || []).length; i++) {
        const v = formData.variants[i];
        const vPrice = v.price !== '' && v.price != null ? Number(v.price) : null;
        const vOrig = v.originalPrice !== '' && v.originalPrice != null ? Number(v.originalPrice) : null;
        if (vPrice !== null && vPrice < 0) {
          setError(`Combination "${v.name || i + 1}" Selling Price cannot be negative.`);
          setSubmitting(false);
          return;
        }
        if (vOrig !== null && vPrice !== null && vOrig < vPrice) {
          setError(`Combination "${v.name || i + 1}" Original Price cannot be lower than Selling Price.`);
          setSubmitting(false);
          return;
        }
      }

      if (formData.discountPrice !== '' && formData.discountPrice !== null && formData.discountPrice !== undefined) {
        if (!Number.isFinite(Number(formData.discountPrice)) || Number(formData.discountPrice) < 0) {
          setError('Discount Price must be a valid non-negative number.');
          setSubmitting(false);
          return;
        }
        if (Number(formData.discountPrice) > Number(formData.price)) {
          setError('Discount Price cannot be greater than Product Price.');
          setSubmitting(false);
          return;
        }
      }
      const enteredStock = formData.stock === '' ? undefined : Number(formData.stock);
      if (enteredStock !== undefined && (!Number.isSafeInteger(enteredStock) || enteredStock < 0)) {
        setError('Stock must be a non-negative whole number.');
        setSubmitting(false);
        return;
      }

      const calculatedDiscount = (formData.price && Number(formData.discountPrice) > 0 && Number(formData.price) > 0 && Number(formData.discountPrice) < Number(formData.price))
        ? Math.round(((Number(formData.price) - Number(formData.discountPrice)) / Number(formData.price)) * 100)
        : null;
      const savedOriginalPrice = Number(editingProduct?.originalPrice ?? editingProduct?.price);
      const savedDiscountPrice = editingProduct?.discountPrice == null || editingProduct.discountPrice === ''
        ? null
        : Number(editingProduct.discountPrice);
      const enteredDiscountPrice = formData.discountPrice === '' || formData.discountPrice == null
        ? null
        : Number(formData.discountPrice);
      const savedDiscountPercentage = Number(editingProduct?.discountPercentage);
      const unchangedSavedPricing = Boolean(editingProduct) &&
        savedOriginalPrice === Number(formData.price) &&
        savedDiscountPrice === enteredDiscountPrice;
      const discountPercentage = unchangedSavedPricing &&
        Number(formData.discountPercentage) === savedDiscountPercentage &&
        Number.isFinite(savedDiscountPercentage) &&
        savedDiscountPercentage > 0 &&
        savedDiscountPercentage <= 100
        ? savedDiscountPercentage
        : calculatedDiscount;

      const payload = {
        ...formData,
        originalPrice: Number(formData.price),
        price: Number(formData.price),
        discountPrice: formData.discountPrice === '' ||
          formData.discountPrice === null ||
          formData.discountPrice === undefined ||
          !Number.isFinite(Number(formData.discountPrice)) ||
          Number(formData.discountPrice) <= 0 ||
          Number(formData.discountPrice) === Number(formData.price)
          ? null
          : Number(formData.discountPrice),
        discountPercentage,
        shortDescription: formData.shortDescription?.trim() || '',
        description: formData.description?.trim() || formData.productOverview?.trim() || '',
        productOverview: formData.productOverview?.trim() || formData.description?.trim() || '',
        keyFeatures: (formData.keyFeatures || formData.features || '').split(/\r?\n/).map(f => f.trim()).filter(Boolean),
        applications: formData.applications?.trim() || formData.applicationsInfo?.description?.trim() || '',
        applicationsInfo: {
          description: formData.applicationsInfo?.description?.trim() || formData.applications?.trim() || '',
          uses: (formData.applicationsInfo?.uses || '').split(/\r?\n/).map(u => u.trim()).filter(Boolean),
          instructions: formData.applicationsInfo?.instructions?.trim() || ''
        },
        features: (formData.features || formData.keyFeatures || '').split(/\r?\n/).map(f => f.trim()).filter(Boolean),
        technicalSpecifications: (formData.technicalSpecifications || [])
          .map(spec => ({ name: spec.name?.trim(), value: spec.value?.trim() }))
          .filter(spec => spec.name && spec.value),
        shippingReturns: {
          shipping: formData.shippingReturns?.shipping?.trim() || '',
          delivery: formData.shippingReturns?.delivery?.trim() || '',
          returns: formData.shippingReturns?.returns?.trim() || '',
          warranty: formData.shippingReturns?.warranty?.trim() || ''
        },
        mrp: formData.mrp === '' ? (formData.discountPrice ? Number(formData.price) : null) : Number(formData.mrp),
        stock: enteredStock,
        attributes: (formData.attributes || [])
          .map((attr, idx) => ({
            name: (attr.name || '').trim(),
            displayOrder: idx,
            options: (attr.options || [])
              .filter(opt => (opt.value || opt.label || '').trim() !== '')
              .map(opt => ({
                label: (opt.value || opt.label || '').trim(),
                colorHex: (attr.name || '').trim().toLowerCase() === 'colour' || (attr.name || '').trim().toLowerCase() === 'color'
                  ? (opt.colorHex || '#000000')
                  : ''
              }))
          }))
          .filter(attr => attr.name && attr.options.length > 0),
        variants: (formData.variants || [])
          .filter(variant => variant.name?.trim())
          .map((variant, idx) => ({
            ...(variant._id ? { _id: variant._id } : {}),
            name: variant.name.trim(),
            attributes: Array.isArray(variant.attributes) ? variant.attributes : [],
            colorName: variant.colorName?.trim() || '',
            colorHex: variant.colorHex?.trim() || '',
            price: variant.price !== '' && variant.price != null ? Number(variant.price) : null,
            originalPrice: variant.originalPrice !== '' && variant.originalPrice != null ? Number(variant.originalPrice) : null,
            stock: variant.stock !== '' && variant.stock != null ? Number(variant.stock) : null,
            sku: variant.sku?.trim() || `${(formData.sku || formData.name || 'VAR').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8)}-${idx + 1}`,
            isActive: variant.isActive !== false,
            image: variant.image && typeof variant.image === 'object' && variant.image.data
              ? { data: variant.image.data, contentType: variant.image.contentType || 'image/jpeg' }
              : { data: '', contentType: '' },
            size: variant.size?.trim() || ''
          })),
        isFeatured: Boolean(formData.isFeatured),
        isBestSeller: Boolean(formData.isBestSeller),
        isActive: formData.isActive !== false
      };

      if (editingProduct) {
        const id = editingProduct._id || editingProduct.id || editingProduct.sku;
        await updateAdminProduct(id, payload);
        const [productsData, persistedProduct] = await Promise.all([
          fetchAdminProducts(),
          fetchAdminProductById(id)
        ]);
        const persistedProducts = Array.isArray(productsData?.products) ? productsData.products : [];
        if (!persistedProduct) {
          throw new Error('The updated product was not returned by the product API. Refresh and check the product before proceeding.');
        }
        verifyPersistedProduct(persistedProduct, payload);
        setProducts(persistedProducts);
        setSuccess(`Product '${formData.name}' updated.`);
      } else {
        const created = await createAdminProduct(payload);
        const [productsData, persistedProduct] = await Promise.all([
          fetchAdminProducts(),
          fetchAdminProductById(created._id || created.id || created.sku)
        ]);
        const persistedProducts = Array.isArray(productsData?.products) ? productsData.products : [];
        if (!persistedProduct) {
          throw new Error('The created product was not returned by the product API. Refresh and check the product before proceeding.');
        }
        verifyPersistedProduct(persistedProduct, payload);
        setProducts(persistedProducts);
        setSuccess(`Product '${formData.name}' created.`);
      }
      setShowModal(false);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const startStockEdit = product => {
    const id = String(product._id || product.id || product.sku);
    setEditingStockId(id);
    setStockDraft(String(product.stock ?? ''));
    setError('');
    setSuccess('');
  };

  const saveStock = async id => {
    const stock = Number(stockDraft);
    if (!Number.isSafeInteger(stock) || stock < 0 || stockDraft.trim() === '') {
      setError('Stock must be a non-negative whole number.');
      return;
    }

    setSavingStockId(id);
    setError('');
    setSuccess('');
    try {
      const updated = await updateAdminProductStock(id, stock);
      setProducts(current => current.map(product =>
        String(product._id || product.id || product.sku) === id
          ? { ...product, ...updated }
          : product
      ));
      setEditingStockId('');
      setStockDraft('');
      setSuccess(`Stock updated to ${updated.stock} units.`);
    } catch (err) {
      setError(err.message || 'Failed to update stock.');
    } finally {
      setSavingStockId('');
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      setError('');
      await deleteAdminProduct(deleteId);
      setProducts(prev => prev.filter(p => (p._id || p.id || p.sku) !== deleteId));
      setDeleteId(null);
      setSuccess('Product deleted successfully.');
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to delete product');
    }
  };

  const filteredProducts = products.filter(p => {
    const matchSearch =
      !search ||
      p.name?.toLowerCase().includes(search.toLowerCase()) ||
      p.sku?.toLowerCase().includes(search.toLowerCase()) ||
      p.brand?.toLowerCase().includes(search.toLowerCase());

    const matchCategory =
      selectedCategory === 'All' || p.category === selectedCategory;

    const matchBrand =
      selectedBrand === 'All' || p.brand === selectedBrand;

    const matchStatus =
      selectedStatus === 'All' ||
      (selectedStatus === 'Active' && p.isActive !== false) ||
      (selectedStatus === 'Draft' && p.isActive === false);

    const matchStockStatus = selectedStockStatus === 'All' ||
      getProductStockStatus(p.stock) === selectedStockStatus;

    return matchSearch && matchCategory && matchBrand && matchStatus && matchStockStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const activePage = Math.min(currentPage, totalPages);
  const visibleProducts = filteredProducts.slice(
    (activePage - 1) * pageSize,
    activePage * pageSize
  );

  const applicableBrands = brands.filter(brand => {
    if (!formData.category) return true;
    if (!Array.isArray(brand.categories) || brand.categories.length === 0) return true;
    return brand.categories.includes(formData.category);
  });

  return (
    <div className="flex-1 flex flex-col min-h-full">
      <Topbar
        title="Products & Inventory"
        subtitle="Catalog database, specifications, variants, packaging, and stock balances"
        onMenuClick={toggleMobileMenu}
      />

      <main className="min-w-0 p-3.5 sm:p-6 lg:p-8 space-y-6 flex-1 max-w-7xl w-full mx-auto">
        {/* Search & Multi-Filter Bar */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-lg border border-[#E2E8F0]">
          <div className="flex-1 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
            {/* Search Input */}
            <div className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-[220px]">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => { setSearch(e.target.value); setCurrentPage(1); }}
                placeholder="Search products by title, SKU, brand..."
                className="w-full h-[42px] pl-10 pr-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
              />
            </div>

            {/* Category Dropdown */}
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[170px]">
              <select
                value={selectedCategory}
                onChange={e => { setSelectedCategory(e.target.value); setCurrentPage(1); }}
                className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
              >
                <option value="All">All Categories ({categories.length})</option>
                {categories.map(c => (
                  <option key={c._id || c.slug} value={c.slug || c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Brand Dropdown */}
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[150px]">
              <select
                value={selectedBrand}
                onChange={e => { setSelectedBrand(e.target.value); setCurrentPage(1); }}
                className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
              >
                <option value="All">All Brands ({brands.length})</option>
                {brands.map(b => (
                  <option key={b._id || b.slug} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Status Dropdown */}
            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[130px]">
              <select
                value={selectedStatus}
                onChange={e => { setSelectedStatus(e.target.value); setCurrentPage(1); }}
                className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Draft">Inactive</option>
              </select>
              <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[150px]">
              <select
                value={selectedStockStatus}
                onChange={e => { setSelectedStockStatus(e.target.value); setCurrentPage(1); }}
                className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
              >
                <option value="All">All Stock Levels</option>
                <option value="In Stock">In Stock</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Critical Stock">Critical Stock</option>
                <option value="Out of Stock">Out of Stock</option>
              </select>
              <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={() =>
                setViewMode(prev => (prev === 'bulkPriceStock' ? 'catalog' : 'bulkPriceStock'))
              }
              className={`h-[40px] px-4 text-[13.5px] font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-2 cursor-pointer border ${
                viewMode === 'bulkPriceStock'
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white hover:bg-slate-50 text-[#0F172A] border-[#CBD5E1]'
              }`}
            >
              <IndianRupee className="w-4 h-4" />
              <span>
                {viewMode === 'bulkPriceStock' ? 'Back to Products' : 'Manage Prices & Stock'}
              </span>
            </button>

            <button
              onClick={openAddModal}
              className="h-[40px] px-4 bg-[#B8862D] hover:bg-[#9c7126] text-white text-[13.5px] font-semibold rounded-md transition-colors inline-flex items-center justify-center gap-2 flex-shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-md text-red-700 text-[13.5px] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => loadData(true)}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[12px] font-semibold transition cursor-pointer flex-shrink-0"
            >
              Retry
            </button>
          </div>
        )}
        {success && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800 text-[13.5px] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {/* Bulk Price & Stock Manager or Standard Products Table */}
        {viewMode === 'bulkPriceStock' ? (
          <BulkPriceStockManager
            products={products}
            onProductsUpdated={updatedList => {
              const updatedMap = new Map(
                updatedList.map(item => [String(item._id || item.id), item])
              );
              setProducts(prev =>
                prev.map(p => updatedMap.get(String(p._id || p.id)) || p)
              );
            }}
          />
        ) : loading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map(n => (
              <div key={n} className="h-16 bg-white rounded-lg border border-[#E2E8F0] animate-pulse" />
            ))}
          </div>
        ) : failedResources.includes('products') && products.length === 0 ? (
          <div className="p-14 text-center bg-white rounded-lg border border-[#E2E8F0]">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
            <h3 className="text-[18px] font-[650] text-[#1E293B]">Products Could Not Be Loaded</h3>
            <p className="text-[14px] text-[#64748B] mt-1">
              Retry the failed request to load the product catalog.
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-14 text-center bg-white rounded-lg border border-[#E2E8F0]">
            <Package className="w-12 h-12 text-[#94A3B8] mx-auto mb-3" />
            <h3 className="text-[18px] font-[650] text-[#1E293B]">No Products Found</h3>
            <p className="text-[14px] text-[#64748B] mt-1">
              Add a new product or check your search and filter criteria.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[1060px] text-left">
                <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Product Title</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Brand</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Category</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Regular / Discount Price</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Stock Balance</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Stock Status</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold">Status</th>
                    <th className="px-5 py-3.5 text-[12.5px] font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[#1E293B]">
                  {visibleProducts.map(p => (
                    <tr key={p._id || p.sku} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-md border border-[#E2E8F0] bg-white p-0.5 flex items-center justify-center overflow-hidden flex-shrink-0">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt={p.name}
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  e.target.style.display = 'none';
                                  e.target.parentElement.innerHTML = '<span class="flex items-center justify-center w-full h-full"><svg class="w-4 h-4 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg></span>';
                                }}
                              />
                            ) : (
                              <Package className="w-4 h-4 text-[#94A3B8]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[14px] font-semibold text-[#1E293B] block truncate max-w-[280px]">
                              {p.name}
                            </span>
                            <span className="text-[12px] font-mono text-[#64748B] block mt-0.5">
                              {p.sku || 'No SKU'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        <span className="text-[13px] font-semibold text-[#1E293B]">
                          {p.brand || '—'}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-[14px] text-[#475569]">
                        {categories.find(category => category.slug === p.category)?.name || p.category}
                      </td>

                      <td className="px-5 py-3.5">
                        <div className="space-y-0.5">
                          <div className="text-[13px] font-semibold text-[#1E293B]">
                            Regular: {(p.originalPrice ?? p.price) != null
                              ? `₹${Number(p.originalPrice ?? p.price).toLocaleString('en-IN')}`
                              : 'Not set'}
                          </div>
                          <div className="text-[12px] text-[#64748B]">
                            Discount: {p.discountPrice != null &&
                              Number(p.discountPrice) < Number(p.originalPrice ?? p.price)
                              ? `₹${Number(p.discountPrice).toLocaleString('en-IN')}`
                              : '—'}
                          </div>
                          {p.variants?.length > 1 && (
                            <span className="text-[12px] text-[#64748B] block mt-0.5">{p.variants.length} options</span>
                          )}
                        </div>
                      </td>

                      <td className="px-5 py-3.5">
                        {editingStockId === String(p._id || p.id || p.sku) ? (
                          <div className="flex flex-col items-start gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={stockDraft}
                              onChange={event => setStockDraft(event.target.value)}
                              aria-label={`Stock quantity for ${p.name}`}
                              className="h-10 w-24 rounded border border-[#CBD5E1] px-2 text-[13px]"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingStockId === String(p._id || p.id || p.sku)}
                                onClick={() => saveStock(String(p._id || p.id || p.sku))}
                                className="min-h-9 px-1 text-left text-[12px] font-semibold text-emerald-700 hover:underline disabled:opacity-50"
                              >
                                {savingStockId === String(p._id || p.id || p.sku) ? 'Saving…' : 'Save Changes'}
                              </button>
                              <button
                                type="button"
                                onClick={() => { setEditingStockId(''); setStockDraft(''); }}
                                className="min-h-9 px-1 text-[12px] font-semibold text-[#64748B] hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="text-[14px] font-medium text-[#1E293B]">
                              {Number.isSafeInteger(p.stock) ? `${p.stock} units` : 'Not set'}
                            </span>
                            <button
                              type="button"
                              onClick={() => startStockEdit(p)}
                              className="inline-flex min-h-9 items-center text-[12px] font-semibold text-[#B8862D] hover:underline"
                            >
                              Edit Stock
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-3.5">
                        {(() => {
                          const stockStatus = getProductStockStatus(p.stock);
                          return (
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded border text-[12px] font-medium ${getStockStatusClass(stockStatus)}`}>
                              {stockStatus}
                            </span>
                          );
                        })()}
                      </td>

                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded text-[12px] font-medium ${p.isActive !== false ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                          {p.isActive !== false ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEditModal(p)}
                            disabled={loadingProductId === String(p._id || p.id || p.sku)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#1E293B]"
                            title="Edit Product"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteId(p._id || p.sku)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
                            title="Delete Product"
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 border-t border-[#E2E8F0] text-[13px] text-[#64748B]">
              <span>
                Showing {filteredProducts.length ? (activePage - 1) * pageSize + 1 : 0} to {Math.min(activePage * pageSize, filteredProducts.length)} of {filteredProducts.length} entries
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage(Math.max(1, activePage - 1))}
                  disabled={activePage === 1}
                  className="h-10 px-3.5 border border-[#E2E8F0] rounded text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed font-medium text-[13px]"
                >
                  Previous
                </button>
                <span className="tabular-nums px-2 font-medium">Page {activePage} of {totalPages}</span>
                <button
                  type="button"
                  onClick={() => setCurrentPage(Math.min(totalPages, activePage + 1))}
                  disabled={activePage >= totalPages}
                  className="h-10 px-3.5 border border-[#E2E8F0] rounded text-[#1E293B] hover:bg-[#F8FAFC] disabled:opacity-40 disabled:cursor-not-allowed font-medium text-[13px]"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Add / Edit Product Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-slate-900/40 p-2 sm:items-center sm:p-4">
            <div className="relative my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-lg sm:max-h-[90vh]">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-4 sm:px-6">
                <h3 className="text-[18px] font-[650] text-[#1E293B] tracking-tight">
                  {editingProduct ? 'Edit Product' : 'Add Product'}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#1E293B]"
                  aria-label="Close product form"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-6">
                <div>
                  <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Category */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Category *
                    </label>
                    <div className="relative">
                      <select
                        required
                        value={formData.category}
                        onChange={e => {
                          const category = e.target.value;
                          const selectedBrand = brands.find(brand =>
                            brand.name === formData.brand &&
                            Array.isArray(brand.categories) &&
                            brand.categories.includes(category)
                          );
                          setFormData({ ...formData, category, brand: selectedBrand?.name || '' });
                        }}
                        className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
                      >
                        {categories.map(c => (
                          <option key={c._id || c.slug} value={c.slug || c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* Brand */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Brand (optional)
                    </label>
                    <div className="relative">
                      <select
                        value={formData.brand}
                        onChange={e => setFormData({ ...formData, brand: e.target.value })}
                        className="w-full h-[42px] pl-3.5 pr-8 bg-white text-[#1E293B] text-[14px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D] appearance-none cursor-pointer"
                      >
                        <option value="">No identifiable brand</option>
                        {applicableBrands.map(brand => (
                          <option key={brand._id || brand.slug} value={brand.name}>{brand.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* SKU */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      SKU Code
                    </label>
                    <input
                      type="text"
                      value={formData.sku}
                      onChange={e => setFormData({ ...formData, sku: e.target.value })}
                      placeholder="Leave blank if unavailable"
                      className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                    />
                  </div>

                  {/* Pricing Section: Product Price (₹) & Discount Price (₹) */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Regular Price (₹) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={formData.price}
                      onChange={e => {
                        const val = e.target.value;
                        const disc = formData.discountPrice;
                        let pct = '';
                        if (val && disc && Number(val) > 0 && Number(disc) < Number(val)) {
                          pct = Math.round(((Number(val) - Number(disc)) / Number(val)) * 100);
                        }
                        setFormData({
                          ...formData,
                          price: val,
                          discountPercentage: pct
                        });
                      }}
                      placeholder="2500"
                      className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                    />
                  </div>

                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Discount Price (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.discountPrice}
                      onChange={e => {
                        const val = e.target.value;
                        const regPrice = formData.price;
                        let pct = '';
                        if (regPrice && val && Number(regPrice) > 0 && Number(val) < Number(regPrice)) {
                          pct = Math.round(((Number(regPrice) - Number(val)) / Number(regPrice)) * 100);
                        }
                        setFormData({
                          ...formData,
                          discountPrice: val,
                          discountPercentage: pct
                        });
                      }}
                      placeholder="2000"
                      className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                    />
                  </div>

                  {/* Discount Percentage (Auto-calculated, read-only) */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Discount Percentage (%)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={formData.discountPercentage ? `${formData.discountPercentage}%` : ''}
                      placeholder="Auto-calculated (e.g. 20%)"
                      className="w-full h-[42px] px-3.5 bg-slate-50 text-[#64748B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md cursor-not-allowed select-none"
                    />
                  </div>

                  {/* Stock */}
                  <div>
                    <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                      Stock Balance
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={formData.stock}
                      onChange={e => setFormData({ ...formData, stock: e.target.value })}
                      placeholder="Catalog default"
                      className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                    />
                  </div>
                </div>

                {/* Short Description */}
                <div>
                  <label className="block text-[13.5px] font-semibold text-[#1E293B] mb-1.5">
                    Short Description (Brief summary for product card &amp; highlights)
                  </label>
                  <input
                    type="text"
                    value={formData.shortDescription}
                    onChange={e => setFormData({ ...formData, shortDescription: e.target.value })}
                    placeholder="e.g. High-performance polymer-modified tile adhesive"
                    className="w-full h-[42px] px-3.5 bg-white text-[#1E293B] text-[14px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:ring-1 focus:ring-[#B8862D]"
                  />
                </div>

                {/* Product Information & Description Section */}
                <div className="border border-[#E2E8F0] rounded-xl p-4 sm:p-5 bg-[#F8FAFC] space-y-5">
                  <div className="border-b border-slate-200 pb-2">
                    <h4 className="text-[14.5px] font-bold text-[#1E293B]">
                      Product Information &amp; Description
                    </h4>
                    <p className="text-[12px] text-[#64748B]">
                      Configure the 5 detailed customer tabs (Full Description, Applications, Features, Specifications, Shipping &amp; Returns).
                    </p>
                  </div>

                  {/* 1. Full Description & Overview */}
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13.5px] font-bold text-[#1E293B]">
                        1. Full Description &amp; Overview
                      </label>
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Tab 1: Description
                      </span>
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
                        Product Overview
                      </label>
                      <textarea
                        rows={3}
                        value={formData.productOverview}
                        onChange={e => setFormData({
                          ...formData,
                          productOverview: e.target.value,
                          description: e.target.value
                        })}
                        placeholder="Comprehensive overview of formulation, core performance, and surface compatibility..."
                        className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13.5px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* 2. Applications & Uses */}
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13.5px] font-bold text-[#1E293B]">
                        2. Applications &amp; Uses
                      </label>
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Tab 2: Applications
                      </span>
                    </div>
                    <div>
                      <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
                        Where and How It Can Be Used
                      </label>
                      <textarea
                        rows={2}
                        value={formData.applications}
                        onChange={e => setFormData({
                          ...formData,
                          applications: e.target.value,
                          applicationsInfo: { ...formData.applicationsInfo, description: e.target.value }
                        })}
                        placeholder="Suitable for interior and exterior stone surfaces, marble countertops, vitrified tiles..."
                        className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13.5px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Suitable Applications (One per line)
                        </label>
                        <textarea
                          rows={2}
                          value={formData.applicationsInfo?.uses || ''}
                          onChange={e => setFormData({
                            ...formData,
                            applicationsInfo: { ...formData.applicationsInfo, uses: e.target.value }
                          })}
                          placeholder="Marble floor polishing&#10;Granite edge sealing&#10;Tile joint grouting"
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Usage / Application Instructions
                        </label>
                        <textarea
                          rows={2}
                          value={formData.applicationsInfo?.instructions || ''}
                          onChange={e => setFormData({
                            ...formData,
                            applicationsInfo: { ...formData.applicationsInfo, instructions: e.target.value }
                          })}
                          placeholder="Apply evenly with a clean microfiber cloth or floor pad. Allow 15 minutes to penetrate before buffing."
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 3. Product Features */}
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13.5px] font-bold text-[#1E293B]">
                        3. Product Features
                      </label>
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Tab 3: Features
                      </span>
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-slate-700 mb-1">
                        Key Features List (One feature per line)
                      </label>
                      <textarea
                        rows={3}
                        value={formData.keyFeatures || formData.features || ''}
                        onChange={e => setFormData({
                          ...formData,
                          features: e.target.value,
                          keyFeatures: e.target.value
                        })}
                        placeholder="High gloss mirror finish on marble&#10;UV-resistant protective barrier&#10;Non-yellowing formulation"
                        className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13.5px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                      />
                    </div>
                  </div>

                  {/* 4. Technical Specifications */}
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-[13.5px] font-bold text-[#1E293B]">
                          4. Technical Specifications
                        </label>
                        <p className="text-[11.5px] text-slate-500">
                          Add structured rows (e.g. Weight – 20 KG, Coverage – 100 sq ft/L, Density – 1.1 g/cm³).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addSpecRow}
                        className="text-[12px] bg-[#B8862D] text-white px-2.5 py-1 rounded font-semibold hover:bg-amber-700 transition-colors cursor-pointer"
                      >
                        + Add Spec Row
                      </button>
                    </div>

                    {(formData.technicalSpecifications || []).length === 0 ? (
                      <p className="text-[12px] text-slate-400 italic py-1">
                        No technical specifications added yet. Click "+ Add Spec Row" to define parameters.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {formData.technicalSpecifications.map((spec, sIdx) => (
                          <div key={sIdx} className="flex items-center gap-2">
                            <input
                              type="text"
                              placeholder="Spec Name (e.g. Weight, Coverage)"
                              value={spec.name}
                              onChange={e => updateSpecRow(sIdx, 'name', e.target.value)}
                              className="flex-1 h-[36px] bg-[#F8FAFC] text-[13px] text-[#1E293B] px-3 rounded border border-[#E2E8F0] focus:outline-none focus:border-[#B8862D] focus:bg-white"
                            />
                            <input
                              type="text"
                              placeholder="Value (e.g. 20 KG, 150 sq ft)"
                              value={spec.value}
                              onChange={e => updateSpecRow(sIdx, 'value', e.target.value)}
                              className="flex-1 h-[36px] bg-[#F8FAFC] text-[13px] text-[#1E293B] px-3 rounded border border-[#E2E8F0] focus:outline-none focus:border-[#B8862D] focus:bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => removeSpecRow(sIdx)}
                              className="inline-flex h-9 w-9 items-center justify-center text-red-600 hover:text-red-700 hover:bg-red-50 rounded"
                              title="Remove specification row"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 5. Shipping & Returns */}
                  <div className="space-y-3 bg-white p-3.5 rounded-lg border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <label className="block text-[13.5px] font-bold text-[#1E293B]">
                        5. Shipping &amp; Returns Policy
                      </label>
                      <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                        Tab 5: Shipping
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Shipping &amp; Dispatch Details
                        </label>
                        <textarea
                          rows={2}
                          value={formData.shippingReturns?.shipping || ''}
                          onChange={e => setFormData({
                            ...formData,
                            shippingReturns: { ...formData.shippingReturns, shipping: e.target.value }
                          })}
                          placeholder="Dispatched within 24–48 hours from authorized regional hub..."
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Delivery Timeframes
                        </label>
                        <textarea
                          rows={2}
                          value={formData.shippingReturns?.delivery || ''}
                          onChange={e => setFormData({
                            ...formData,
                            shippingReturns: { ...formData.shippingReturns, delivery: e.target.value }
                          })}
                          placeholder="Doorstep delivery in 2–4 days for metro cities, 4–7 days nationwide..."
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Return Policy
                        </label>
                        <textarea
                          rows={2}
                          value={formData.shippingReturns?.returns || ''}
                          onChange={e => setFormData({
                            ...formData,
                            shippingReturns: { ...formData.shippingReturns, returns: e.target.value }
                          })}
                          placeholder="7-Day hassle-free return on unopened containers with intact seal..."
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-slate-700 mb-1">
                          Warranty / Manufacturer Guarantee
                        </label>
                        <textarea
                          rows={2}
                          value={formData.shippingReturns?.warranty || ''}
                          onChange={e => setFormData({
                            ...formData,
                            shippingReturns: { ...formData.shippingReturns, warranty: e.target.value }
                          })}
                          placeholder="100% Genuine manufacturer authentic chemical warranty..."
                          className="w-full p-2.5 bg-[#F8FAFC] text-[#1E293B] text-[13px] placeholder-[#94A3B8] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Product Variants & Packaging */}
                <div className="border border-[#E2E8F0] rounded-lg p-5 bg-white space-y-4">
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[#1E293B]">Product Variants &amp; Packaging</h3>
                      <p className="text-[12.5px] text-[#64748B] mt-0.5">
                        Add different product options such as Colour, Size, Thickness, Weight and Packaging.
                      </p>
                    </div>
                    <div className="relative inline-block" ref={variationMenuRef}>
                      <button
                        type="button"
                        aria-expanded={showVariationTypeMenu}
                        aria-haspopup="listbox"
                        onClick={e => {
                          if (!showVariationTypeMenu) {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const spaceBelow = window.innerHeight - rect.bottom;
                            setVariationMenuDirection(spaceBelow < 340 ? 'up' : 'down');
                          }
                          setShowVariationTypeMenu(prev => !prev);
                        }}
                        className="px-4 py-2 rounded-md bg-[#B8862D] hover:bg-[#A07425] text-white text-[13px] font-semibold shadow-sm cursor-pointer transition-colors"
                      >
                        + Add Attribute
                      </button>
                      {showVariationTypeMenu && (
                        <div
                          role="listbox"
                          className={`absolute left-0 w-56 bg-white border border-[#E2E8F0] rounded-lg shadow-xl z-50 py-1.5 ${
                            variationMenuDirection === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
                          }`}
                        >
                          <div className="px-3.5 py-1.5 text-[11px] font-semibold text-[#64748B] uppercase tracking-wider border-b border-[#F1F5F9]">
                            Select Variation Type
                          </div>
                          {ATTRIBUTE_TYPES.map(type => {
                            const alreadyAdded =
                              type !== 'Custom' &&
                              (formData.attributes || []).some(
                                a => (a.name || '').trim().toLowerCase() === type.toLowerCase()
                              );
                            return (
                              <button
                                key={type}
                                type="button"
                                role="option"
                                disabled={alreadyAdded}
                                onClick={() => addAttributeGroup(type)}
                                className={`w-full text-left px-3.5 py-2 text-[13px] font-medium transition-colors flex items-center justify-between ${
                                  alreadyAdded
                                    ? 'text-[#94A3B8] bg-[#F8FAFC] cursor-not-allowed'
                                    : 'text-[#1E293B] hover:bg-[#FFFBEB] hover:text-[#B8862D] cursor-pointer'
                                }`}
                              >
                                <span>{type}</span>
                                {alreadyAdded && <span className="text-[11px] text-[#94A3B8]">Added</span>}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Variation Cards */}
                  {(formData.attributes || []).length > 0 && (
                    <div className="space-y-3">
                      {formData.attributes.map((attr, attrIdx) => {
                        const attrName = (attr.name || '').trim();
                        const lowerName = attrName.toLowerCase();
                        const isColour = lowerName === 'colour' || lowerName === 'color';
                        const optionPlaceholder = isColour
                          ? 'Option Name (e.g. Black)'
                          : lowerName === 'size'
                            ? 'Option Name (e.g. 1 KG, 5 KG)'
                            : lowerName === 'thickness'
                              ? 'Thickness value & unit (e.g. 1.5 mm)'
                              : lowerName === 'weight'
                                ? 'Weight value & unit (e.g. 500 g, 5 kg)'
                                : lowerName === 'length'
                                  ? 'Length value & unit (e.g. 10 m)'
                                  : lowerName === 'packaging'
                                    ? 'Packaging name (e.g. Bucket, Drum)'
                                    : 'Option Name';

                        return (
                          <div key={attrIdx} className="p-4 bg-[#F8FAFC] rounded-lg border border-[#E2E8F0] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 flex-1">
                                <span className="text-[13.5px] font-semibold text-[#1E293B]">
                                  Variation {attrIdx + 1} – {attr.isCustom ? (attrName || 'Custom') : attrName}
                                </span>
                                {attr.isCustom && (
                                  <input
                                    type="text"
                                    placeholder="Enter custom variation name"
                                    value={attr.name || ''}
                                    onChange={e => updateCustomAttributeName(attrIdx, e.target.value)}
                                    className="h-[34px] px-3 bg-white text-[#1E293B] text-[13px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D]"
                                  />
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => deleteAttributeGroup(attrIdx)}
                                className="px-2.5 py-1 text-[12px] font-medium text-red-600 hover:bg-red-50 rounded-md border border-red-200 cursor-pointer"
                              >
                                Delete Variation
                              </button>
                            </div>

                            {/* Compact Option Chips + Add Row */}
                            <div className="space-y-2.5">
                              {(attr.options || []).some(o => (o.value || '').trim() !== '') && (
                                <div className="flex flex-wrap gap-2">
                                  {(attr.options || []).map((opt, optIdx) => {
                                    const val = (opt.value || '').trim();
                                    if (!val) return null;
                                    return (
                                      <span
                                        key={optIdx}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E2E8F0] text-[12.5px] font-medium text-[#1E293B]"
                                      >
                                        {isColour && opt.colorHex && (
                                          <span
                                            className="w-3 h-3 rounded-full border border-[#CBD5E1] shrink-0"
                                            style={{ backgroundColor: opt.colorHex }}
                                          />
                                        )}
                                        <span>{val}</span>
                                        <button
                                          type="button"
                                          onClick={() => removeAttributeOption(attrIdx, optIdx)}
                                          className="ml-0.5 text-[#94A3B8] hover:text-red-600 font-bold cursor-pointer leading-none"
                                          title="Remove option"
                                        >
                                          ×
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  placeholder={optionPlaceholder}
                                  value={optionDrafts[attrIdx]?.value || ''}
                                  onChange={e =>
                                    setOptionDrafts(prev => ({
                                      ...prev,
                                      [attrIdx]: { ...(prev[attrIdx] || { colorHex: '#000000' }), value: e.target.value }
                                    }))
                                  }
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const draftVal = (optionDrafts[attrIdx]?.value || '').trim();
                                      if (!draftVal) return;
                                      const draftHex = optionDrafts[attrIdx]?.colorHex || '#000000';
                                      setFormData(prev => {
                                        const updated = [...(prev.attributes || [])];
                                        const existingOpts = (updated[attrIdx]?.options || []).filter(o => (o.value || '').trim() !== '');
                                        if (existingOpts.some(o => o.value.toLowerCase() === draftVal.toLowerCase())) {
                                          return prev;
                                        }
                                        updated[attrIdx] = {
                                          ...updated[attrIdx],
                                          options: [...existingOpts, { value: draftVal, colorHex: draftHex }]
                                        };
                                        return { ...prev, attributes: updated };
                                      });
                                      setOptionDrafts(prev => ({ ...prev, [attrIdx]: { value: '', colorHex: '#000000' } }));
                                    }
                                  }}
                                  className="flex-1 min-w-[180px] h-[34px] px-3 bg-white text-[#1E293B] text-[13px] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#B8862D]"
                                />
                                {isColour && (
                                  <div className="flex items-center gap-1.5 h-[34px] px-2 bg-white rounded-md border border-[#E2E8F0]">
                                    <input
                                      type="color"
                                      value={optionDrafts[attrIdx]?.colorHex || '#000000'}
                                      onChange={e =>
                                        setOptionDrafts(prev => ({
                                          ...prev,
                                          [attrIdx]: { ...(prev[attrIdx] || { value: '' }), colorHex: e.target.value }
                                        }))
                                      }
                                      className="w-5 h-5 rounded border-0 cursor-pointer bg-transparent p-0"
                                      title="Pick colour"
                                    />
                                    <span className="text-[11px] font-mono text-[#64748B]">
                                      {optionDrafts[attrIdx]?.colorHex || '#000000'}
                                    </span>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const draftVal = (optionDrafts[attrIdx]?.value || '').trim();
                                    if (!draftVal) return;
                                    const draftHex = optionDrafts[attrIdx]?.colorHex || '#000000';
                                    setFormData(prev => {
                                      const updated = [...(prev.attributes || [])];
                                      const existingOpts = (updated[attrIdx]?.options || []).filter(o => (o.value || '').trim() !== '');
                                      if (existingOpts.some(o => o.value.toLowerCase() === draftVal.toLowerCase())) {
                                        return prev;
                                      }
                                      updated[attrIdx] = {
                                        ...updated[attrIdx],
                                        options: [...existingOpts, { value: draftVal, colorHex: draftHex }]
                                      };
                                      return { ...prev, attributes: updated };
                                    });
                                    setOptionDrafts(prev => ({ ...prev, [attrIdx]: { value: '', colorHex: '#000000' } }));
                                  }}
                                  className="px-3 h-[34px] rounded-md bg-[#B8862D] hover:bg-[#A07425] text-white text-[12.5px] font-semibold cursor-pointer"
                                >
                                  + Add
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Generate Product Combinations Button */}
                  {(formData.attributes || []).length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[12.5px] text-[#64748B]">
                        {(formData.variants || []).length > 0
                          ? `${formData.variants.length} combination(s) ready`
                          : 'Click Generate Product Combinations to create editable rows'}
                      </span>
                      <button
                        type="button"
                        onClick={generateVariations}
                        className="px-4 py-2 rounded-md bg-[#1E293B] hover:bg-[#0F172A] text-white text-[13px] font-semibold cursor-pointer transition-colors"
                      >
                        Generate Product Combinations
                      </button>
                    </div>
                  )}

                  {/* Combination Management Table */}
                  {(formData.variants || []).length > 0 && (
                    <div className="overflow-x-auto border border-[#E2E8F0] rounded-md bg-white">
                      <table className="w-full text-left border-collapse text-[12.5px]">
                        <thead>
                          <tr className="bg-[#F1F5F9] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                            {(formData.attributes || [])
                              .filter(a => (a.name || '').trim())
                              .map((attr, idx) => (
                                <th key={idx} className="px-3 py-2 whitespace-nowrap">{attr.name}</th>
                              ))}
                            {(!(formData.attributes || []).some(a => (a.name || '').trim())) && (
                              <th className="px-3 py-2 whitespace-nowrap">Combination</th>
                            )}
                            <th className="px-3 py-2 whitespace-nowrap">Selling Price (₹)</th>
                            <th className="px-3 py-2 whitespace-nowrap">Original Price (₹)</th>
                            <th className="px-3 py-2 whitespace-nowrap">Discount %</th>
                            <th className="px-3 py-2 whitespace-nowrap">Stock</th>
                            <th className="px-3 py-2 whitespace-nowrap">SKU</th>
                            <th className="px-3 py-2 whitespace-nowrap">Image</th>
                            <th className="px-3 py-2 whitespace-nowrap">Status</th>
                            <th className="px-3 py-2 whitespace-nowrap"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {formData.variants.map((v, i) => {
                            const activeAttrs = (formData.attributes || []).filter(a => (a.name || '').trim());
                            return (
                              <tr key={v._id || i} className="hover:bg-[#F8FAFC]">
                                {activeAttrs.length > 0 ? (
                                  activeAttrs.map((attr, aIdx) => {
                                    const matchedAttr = (v.attributes || []).find(
                                      va => (va.name || '').toLowerCase() === attr.name.trim().toLowerCase()
                                    );
                                    return (
                                      <td key={aIdx} className="px-3 py-2 font-medium text-[#1E293B] whitespace-nowrap">
                                        {matchedAttr?.value || '-'}
                                      </td>
                                    );
                                  })
                                ) : (
                                  <td className="px-3 py-2 font-medium text-[#1E293B] whitespace-nowrap">{v.name}</td>
                                )}
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={v.price ?? ''}
                                    onChange={e => updateCombinationRow(i, 'price', e.target.value)}
                                    className="w-24 h-[30px] px-2 bg-white border border-[#E2E8F0] rounded text-[12.5px] text-[#1E293B] focus:outline-none focus:border-[#B8862D]"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={v.originalPrice ?? ''}
                                    onChange={e => updateCombinationRow(i, 'originalPrice', e.target.value)}
                                    className="w-24 h-[30px] px-2 bg-white border border-[#E2E8F0] rounded text-[12.5px] text-[#1E293B] focus:outline-none focus:border-[#B8862D]"
                                  />
                                </td>
                                <td className="px-3 py-1.5 whitespace-nowrap">
                                  {(() => {
                                    const sp = Number(v.price);
                                    const op = Number(v.originalPrice);
                                    if (Number.isFinite(sp) && Number.isFinite(op) && op > sp && op > 0) {
                                      const pct = Math.round(((op - sp) / op) * 100);
                                      return <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[11.5px]">{pct}% OFF</span>;
                                    }
                                    return <span className="text-[#94A3B8] text-[12px]">—</span>;
                                  })()}
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={v.stock ?? ''}
                                    onChange={e => updateCombinationRow(i, 'stock', e.target.value)}
                                    className="w-20 h-[30px] px-2 bg-white border border-[#E2E8F0] rounded text-[12.5px] text-[#1E293B] focus:outline-none focus:border-[#B8862D]"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    value={v.sku || ''}
                                    onChange={e => updateCombinationRow(i, 'sku', e.target.value)}
                                    className="w-28 h-[30px] px-2 bg-white border border-[#E2E8F0] rounded text-[12.5px] text-[#1E293B] focus:outline-none focus:border-[#B8862D]"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <div className="flex items-center gap-1.5">
                                    <label className="px-2 py-1 rounded border border-dashed border-[#CBD5E1] hover:border-[#B8862D] bg-[#F8FAFC] text-[11px] text-[#64748B] cursor-pointer whitespace-nowrap">
                                      <span>{(v.image?.data || (typeof v.image === 'string' && v.image)) ? 'Change' : 'Upload'}</span>
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/jpg"
                                        className="hidden"
                                        onChange={e => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
                                            alert('Only JPG, JPEG, PNG, and WebP images are supported.');
                                            return;
                                          }
                                          if (file.size > 2 * 1024 * 1024) {
                                            alert('Variant image must be under 2MB.');
                                            return;
                                          }
                                          const reader = new FileReader();
                                          reader.onloadend = () => {
                                            const resultStr = String(reader.result || '');
                                            const base64Data = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
                                            updateCombinationRow(i, 'image', {
                                              data: base64Data,
                                              contentType: file.type || 'image/jpeg'
                                            });
                                          };
                                          reader.readAsDataURL(file);
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                    {(v.image?.data || (typeof v.image === 'string' && v.image)) && (
                                      <button
                                        type="button"
                                        onClick={() => updateCombinationRow(i, 'image', { data: '', contentType: '' })}
                                        className="text-[11px] text-red-600 hover:underline cursor-pointer"
                                        title="Remove Image"
                                      >
                                        Clear
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => updateCombinationRow(i, 'isActive', v.isActive === false)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${v.isActive !== false
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-slate-200 text-slate-600'
                                      }`}
                                  >
                                    {v.isActive !== false ? 'Active' : 'Inactive'}
                                  </button>
                                </td>
                                <td className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => removeCombinationRow(i)}
                                    className="text-red-500 hover:text-red-700 cursor-pointer"
                                    title="Remove combination"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Product Image Upload */}
                <div className="space-y-4">
                  {/* Primary Image */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[13.5px] font-semibold text-[#1E293B]">
                        Primary Image
                      </label>
                      <span className="text-[11.5px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded font-medium border border-amber-200">
                        Main Display Image
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="flex-1 flex flex-col items-center justify-center p-4 border border-dashed border-[#E2E8F0] hover:border-[#B8862D] rounded-md cursor-pointer bg-[#F8FAFC] transition-colors">
                        <Upload className="w-4 h-4 text-[#64748B] mb-1" />
                        <span className="text-[12.5px] text-[#64748B] font-medium">Click to browse primary image</span>
                        <span className="text-[11px] text-[#94A3B8]">JPG, PNG, WebP up to 8MB</span>
                        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                      </label>

                      {imagePreview && (
                        <div className="relative w-20 h-20 rounded-lg border-2 border-[#B8862D] overflow-hidden bg-white p-1 shadow-2xs flex-shrink-0">
                          <img src={imagePreview} alt="Primary Preview" className="w-full h-full object-contain" />
                          <button
                            type="button"
                            onClick={() => {
                              setImagePreview('');
                              setFormData(prev => ({ ...prev, image: '', primaryImage: '' }));
                            }}
                            className="absolute right-0 top-0 inline-flex h-6 w-6 items-center justify-center rounded-bl-lg bg-slate-900 hover:bg-red-600 text-white transition-colors cursor-pointer"
                            aria-label="Remove primary image"
                            title="Remove Primary Image"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Additional Product Images */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[13.5px] font-semibold text-[#1E293B]">
                        Additional Product Images
                      </label>
                      <span className="text-[11.5px] text-slate-500 font-medium">
                        Gallery / Multi-angle Previews ({additionalPreviews.length})
                      </span>
                    </div>
                    <label className="w-full flex flex-col items-center justify-center p-4 border border-dashed border-[#E2E8F0] hover:border-[#B8862D] rounded-md cursor-pointer bg-[#F8FAFC] transition-colors">
                      <Upload className="w-4 h-4 text-[#64748B] mb-1" />
                      <span className="text-[12.5px] text-[#64748B] font-medium">Click to select multiple additional images</span>
                      <span className="text-[11px] text-[#94A3B8]">Select one or multiple files at once</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleAdditionalImagesChange}
                        className="hidden"
                      />
                    </label>

                    {/* Additional Images Thumbnail Previews */}
                    {additionalPreviews.length > 0 && (
                      <div className="mt-3">
                        <p className="text-[11px] font-medium text-slate-500 mb-2">
                          Attached Gallery Images:
                        </p>
                        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                          {additionalPreviews.map((imgSrc, idx) => (
                            <div
                              key={idx}
                              className="relative aspect-square rounded-lg border border-[#E2E8F0] overflow-hidden bg-white p-1 group shadow-2xs"
                            >
                              <img
                                src={imgSrc}
                                alt={`Gallery ${idx + 1}`}
                                className="w-full h-full object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => removeAdditionalImage(idx)}
                                className="absolute right-0 top-0 inline-flex h-5 w-5 items-center justify-center rounded-bl-md bg-slate-900/90 hover:bg-red-600 text-white transition-colors cursor-pointer"
                                aria-label={`Remove additional image ${idx + 1}`}
                                title="Remove Image"
                              >
                                <X className="w-3 h-3" />
                              </button>
                              <span className="absolute left-1 bottom-1 text-[9px] font-bold bg-black/70 text-white px-1 rounded">
                                #{idx + 1}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Toggles */}
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <label className="flex items-center gap-2 text-[13.5px] text-[#1E293B] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isActive}
                      onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                      className="rounded text-[#B8862D] focus:ring-0 w-4 h-4"
                    />
                    <span>Active in Store</span>
                  </label>

                  <label className="flex items-center gap-2 text-[13.5px] text-[#1E293B] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isFeatured}
                      onChange={e => setFormData({ ...formData, isFeatured: e.target.checked })}
                      className="rounded text-[#B8862D] focus:ring-0 w-4 h-4"
                    />
                    <span>Featured Item</span>
                  </label>

                  <label className="flex items-center gap-2 text-[13.5px] text-[#1E293B] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.isBestSeller}
                      onChange={e => setFormData({ ...formData, isBestSeller: e.target.checked })}
                      className="rounded text-[#B8862D] focus:ring-0 w-4 h-4"
                    />
                    <span>Best Seller</span>
                  </label>
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-[#E2E8F0] pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="h-11 w-full rounded-md border border-[#E2E8F0] px-4 text-[13.5px] font-semibold text-[#1E293B] hover:bg-[#F8FAFC] sm:h-[40px] sm:w-auto"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="h-11 w-full rounded-md bg-[#B8862D] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#9c7126] disabled:opacity-50 sm:h-[40px] sm:w-auto"
                  >
                    {submitting ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteId && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:items-center sm:p-4">
            <div className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-sm space-y-4 overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-lg sm:p-6">
              <div className="flex items-center gap-2.5 text-red-600">
                <AlertCircle className="w-5 h-5" />
                <h3 className="font-semibold text-[17px] text-[#1E293B]">Delete Product</h3>
              </div>
              <p className="text-[13.5px] text-[#64748B] leading-relaxed">
                Are you sure you want to delete this product? It will be removed from both the inventory dashboard and customer store.
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  onClick={() => setDeleteId(null)}
                  className="h-10 px-3.5 rounded-md border border-[#E2E8F0] text-[13px] text-[#1E293B] font-medium hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="h-10 px-3.5 rounded-md bg-red-600 hover:bg-red-700 text-[13px] text-white font-semibold"
                >
                  Delete Product
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
