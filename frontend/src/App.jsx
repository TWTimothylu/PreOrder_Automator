import React, { useState, useEffect, useRef } from 'react';
import { parseCSV } from './utils/csvParser';
import { calculateDiscounts } from './utils/calculator';

function App() {
  // Authentication State
  const [token, setToken] = useState(localStorage.getItem('po_token') || null);
  const [currentUser, setCurrentUser] = useState(localStorage.getItem('po_user') || 'admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  
  // App Workflow State
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);
  
  // Data Input State
  const [csvFile, setCsvFile] = useState(null);
  const [csvEncoding, setCsvEncoding] = useState('utf-8');
  
  // Loaded Data Information
  const [headers, setHeaders] = useState([]);
  const [rawData, setRawData] = useState([]);
  const [sourceInfo, setSourceInfo] = useState(null); // { type, name, rowsCount }

  // Field Mapping & Products Configuration
  const [mappings, setMappings] = useState({
    customerNameField: '',
    pickupTimeField: '',
    productFields: []
  });
  const [products, setProducts] = useState({}); // { [fieldName]: { price: 0, category: '奶酪' } }

  // Message Template
  const [template, setTemplate] = useState(
    '感謝訂購！\n\n🍮本次訂購品項：\n\n{{訂單明細}}\n\n💰共${{總金額}} （現折{{折抵件數}}個）\n\n⏰自取時間：\n{{自取日期}}{{自取時間}}\n台北市萬華區莒光路347巷20號\n再麻煩幫我準備剛好的鈔票~'
  );
  const templateRef = useRef(null);

  // Output Results State
  const [results, setResults] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedCustomer, setFocusedCustomer] = useState(null);

  // Clear toast alert after 3 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Set default customer mapping when headers are loaded
  useEffect(() => {
    if (headers.length > 0) {
      // Find a header that looks like name
      const nameHeader = headers.find(h => 
        h.includes('姓名') || h.includes('名字') || h.includes('Name') || h.toLowerCase() === 'name' || h.includes('顧客') || h.includes('買家')
      );
      // Find a header that looks like pickup time
      const timeHeader = headers.find(h => 
        h.includes('時間') || h.includes('時段') || h.includes('Time') || h.toLowerCase() === 'time' || h.includes('自取') || h.includes('取貨')
      );
      
      // Determine which headers have "$" to be checked as products by default
      const defaultProductFields = headers.filter(h => h.includes('$'));

      // Initialize product configurations for these default products
      const initialProducts = {};
      defaultProductFields.forEach(field => {
        const priceMatch = field.match(/\$(\d+)/);
        const price = priceMatch ? parseFloat(priceMatch[1]) : 0;
        const category = field.includes('奶酪') ? '奶酪' : '不是奶酪';
        initialProducts[field] = { price, category };
      });

      setProducts(prev => ({ ...prev, ...initialProducts }));

      setMappings(prev => ({
        ...prev,
        customerNameField: nameHeader || headers[0] || '',
        pickupTimeField: timeHeader || '',
        productFields: defaultProductFields
      }));

      if (!timeHeader) {
        showToast('⚠️ 未能自動偵測到自取時間欄位，將使用預設時間（19:00）');
      } else {
        showToast(`已自動偵測自取時間欄位「${timeHeader}」`);
      }
    }
  }, [headers]);

  // Toast Helper
  const showToast = (message) => {
    setToast(message);
  };

  // Auth Handlers
  const handleLogin = (e) => {
    e.preventDefault();
    if (!username || !password) {
      setError('請輸入帳號與密碼');
      return;
    }
    if (username === 'admin' && password === 'admin123') {
      const mockToken = 'serverless-token-' + Date.now();
      setToken(mockToken);
      setCurrentUser(username);
      localStorage.setItem('po_token', mockToken);
      localStorage.setItem('po_user', username);
      showToast('登入成功');
    } else {
      setError('帳號或密碼錯誤');
    }
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser('admin');
    localStorage.removeItem('po_token');
    localStorage.removeItem('po_user');
    // Reset wizard
    setStep(1);
    setHeaders([]);
    setRawData([]);
    setResults([]);
    setSourceInfo(null);
  };


  // Data Import: CSV File Upload
  const handleUploadCSV = (e) => {
    e.preventDefault();
    const file = csvFile || (e.target.files && e.target.files[0]);
    if (!file) {
      setError('請選擇 CSV 檔案');
      return;
    }
    
    setLoading(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target.result;
        const { headers: parsedHeaders, data: parsedData } = parseCSV(text);
        
        if (parsedHeaders.length === 0) {
          throw new Error('CSV 檔案為空或無法解析表頭');
        }

        setHeaders(parsedHeaders);
        setRawData(parsedData);
        setSourceInfo({
          type: 'CSV 檔案',
          name: file.name,
          rowsCount: parsedData.length
        });
        showToast(`成功解析 CSV 共 ${parsedData.length} 筆資料`);
        setStep(2);
      } catch (err) {
        setError(`CSV 解析失敗: ${err.message}`);
      } finally {
        setLoading(false);
      }
    };
    reader.onerror = () => {
      setError('讀取檔案失敗');
      setLoading(false);
    };

    reader.readAsText(file, csvEncoding);
  };



  // Step 2 Mapping Handlers
  const handleCustomerFieldChange = (e) => {
    setMappings(prev => ({ ...prev, customerNameField: e.target.value }));
  };

  const handlePickupTimeFieldChange = (e) => {
    const val = e.target.value;
    setMappings(prev => ({ ...prev, pickupTimeField: val }));
    if (!val) {
      showToast('⚠️ 未對應自取時間欄位，將使用預設時間（19:00）');
    } else {
      showToast(`已對應自取時間欄位「${val}」`);
    }
  };

  const handleProductCheckboxChange = (field, checked) => {
    setMappings(prev => {
      const nextProductFields = checked 
        ? [...prev.productFields, field] 
        : prev.productFields.filter(f => f !== field);
      
      // Initialize product settings if checked and not exist
      if (checked && !products[field]) {
        const priceMatch = field.match(/\$(\d+)/);
        const price = priceMatch ? parseFloat(priceMatch[1]) : 0;
        const category = field.includes('奶酪') ? '奶酪' : '不是奶酪';

        setProducts(prevProds => ({
          ...prevProds,
          [field]: { price, category }
        }));
      }

      return {
        ...prev,
        productFields: nextProductFields
      };
    });
  };

  const handleProductConfigChange = (field, key, value) => {
    setProducts(prev => ({
      ...prev,
      [field]: {
        ...prev[field],
        [key]: key === 'price' ? parseFloat(value) || 0 : value
      }
    }));
  };

  // Helper for batch settings
  const handleBatchCategory = (categoryName) => {
    if (!categoryName) return;
    setProducts(prev => {
      const next = { ...prev };
      mappings.productFields.forEach(field => {
        if (next[field]) {
          next[field].category = categoryName;
        }
      });
      return next;
    });
    showToast(`已批次將商品分類設定為「${categoryName}」`);
  };

  const validateMapping = () => {
    if (!mappings.customerNameField) {
      setError('請選擇顧客姓名欄位');
      return false;
    }
    if (mappings.productFields.length === 0) {
      setError('請至少勾選一個商品品項欄位');
      return false;
    }
    return true;
  };

  const proceedToStep3 = () => {
    if (validateMapping()) {
      setStep(3);
    }
  };

  // Step 3 Template insertion
  const insertVariable = (variable) => {
    const textarea = templateRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const before = text.substring(0, start);
    const after = text.substring(end, text.length);

    const newText = before + `{{${variable}}}` + after;
    setTemplate(newText);
    
    // Reset cursor position
    setTimeout(() => {
      textarea.focus();
      const pos = start + variable.length + 4; // length of '{{' + name + '}}'
      textarea.setSelectionRange(pos, pos);
    }, 50);
  };

  // Step 3 Calculation Request
  const handleCalculate = () => {
    setLoading(true);
    setError(null);
    try {
      const resResults = calculateDiscounts(rawData, mappings, products, template);
      setResults(resResults);
      showToast(`計算完成！已生成 ${resResults.length} 位顧客的訊息`);
      setStep(4);
    } catch (err) {
      setError(`計算失敗: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Step 4 Clipboard action
  const copyToClipboard = (text, customerName) => {
    navigator.clipboard.writeText(text)
      .then(() => showToast(`已複製 ${customerName ? `「${customerName}」` : ''}的確認訊息`))
      .catch(() => setError('複製失敗，請手動複製'));
  };

  const copyAllMessages = () => {
    if (results.length === 0) return;
    const allText = results.map(r => `--- ${r.customerName} ---\n${r.message}`).join('\n\n');
    copyToClipboard(allText, '所有顧客');
  };

  const downloadAllMessages = () => {
    if (results.length === 0) return;
    const allText = results.map(r => `--- ${r.customerName} ---\n${r.message}`).join('\n\n');
    
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}${mm}${dd}`;
    
    const blob = new Blob([allText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `顧客確認訊息_${dateStr}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('已下載所有確認訊息');
  };

  // Filtered Results
  const filteredResults = results.filter(r => 
    r.customerName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Statistics
  const totalOriginalAmount = results.reduce((sum, r) => sum + r.originalTotal, 0);
  const totalFinalAmount = results.reduce((sum, r) => sum + r.finalTotal, 0);
  const totalDiscount = totalOriginalAmount - totalFinalAmount;
  const totalQty = results.reduce((sum, r) => sum + r.totalQuantity, 0);

  // Drag and drop CSV handlers
  const [dragActive, setDragActive] = useState(false);
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith('.csv')) {
        setCsvFile(file);
        showToast(`已載入檔案：${file.name}`);
      } else {
        setError('僅支援 CSV 檔案');
      }
    }
  };

  // Render Login Component
  if (!token) {
    return (
      <div className="login-wrapper">
        <div className="login-card glass-card">
          <div className="login-header">
            <div style={{display: 'flex', justifyContent: 'center', marginBottom: '1rem'}}>
              <div className="logo-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                  <line x1="12" y1="22.08" x2="12" y2="12"/>
                </svg>
              </div>
            </div>
            <h1 className="login-title">PreOrder Automator</h1>
            <p style={{color: 'var(--text-secondary)', fontSize: '0.9rem'}}>預購訂單折扣計算與批次訊息發送系統</p>
          </div>

          {error && <div className="alert-bar alert-error">{error}</div>}

          <form onSubmit={handleLogin}>
            <div className="input-group">
              <label htmlFor="username">帳號 (Username)</label>
              <input 
                id="username" 
                type="text" 
                placeholder="請輸入系統管理帳號" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label htmlFor="password">密碼 (Password)</label>
              <input 
                id="password" 
                type="password" 
                placeholder="請輸入系統密碼" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button 
              type="submit" 
              className={`btn btn-primary ${loading ? 'btn-disabled' : ''}`} 
              style={{width: '100%', marginTop: '1rem'}}
              disabled={loading}
            >
              {loading ? '驗證中...' : '登入系統'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main Logged In Application View
  return (
    <div className="app-container">
      {/* Toast Notifications */}
      {toast && (
        <div className="toast-container">
          <div className="toast">{toast}</div>
        </div>
      )}

      {/* Header */}
      <header>
        <div className="logo-section">
          <div className="logo-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
              <line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
          </div>
          <span className="logo-text">PreOrder Automator</span>
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
          <span style={{fontSize: '0.85rem', color: 'var(--text-secondary)'}}>
            管理者已登入 ({currentUser})
          </span>
          <button className="btn btn-secondary" onClick={handleLogout} style={{padding: '0.5rem 1rem', fontSize: '0.85rem'}}>
            登出
          </button>
        </div>
      </header>

      {/* General Error Display */}
      {error && (
        <div className="alert-bar alert-error" style={{marginBottom: '2rem'}}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{marginRight: '0.5rem'}}>
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {error}
        </div>
      )}

      {/* Steps Indicator */}
      <div className="steps-container">
        <div className={`step-node ${step === 1 ? 'active' : step > 1 ? 'completed' : ''}`}>
          <div className="step-num">1</div>
          <span className="step-label">資料輸入</span>
        </div>
        <div className={`step-node ${step === 2 ? 'active' : step > 2 ? 'completed' : ''}`}>
          <div className="step-num">2</div>
          <span className="step-label">欄位對應</span>
        </div>
        <div className={`step-node ${step === 3 ? 'active' : step > 3 ? 'completed' : ''}`}>
          <div className="step-num">3</div>
          <span className="step-label">範本與折扣</span>
        </div>
        <div className={`step-node ${step === 4 ? 'active' : ''}`}>
          <div className="step-num">4</div>
          <span className="step-label">產出結果</span>
        </div>
      </div>

      {/* STEP 1: DATA INPUT */}
      {step === 1 && (
        <div className="glass-card" style={{maxWidth: '800px', margin: '0 auto'}}>
          <h2 style={{marginBottom: '1.5rem', fontFamily: 'var(--font-heading)'}}>請匯入預購 CSV 檔案</h2>
          
          <form onSubmit={handleUploadCSV} style={{display: 'flex', flexDirection: 'column', gap: '1.5rem'}}>
            <div 
              className={`drag-drop-zone ${dragActive ? 'active' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => document.getElementById('csv-file-input').click()}
            >
              <input 
                id="csv-file-input" 
                type="file" 
                accept=".csv" 
                style={{display: 'none'}} 
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setCsvFile(e.target.files[0]);
                    showToast(`已載入檔案：${e.target.files[0].name}`);
                  }
                }}
              />
              <div className="drag-drop-icon">
                <svg width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>
                </svg>
              </div>
              <div>
                <p style={{fontWeight: '600', marginBottom: '0.25rem'}}>拖曳 CSV 檔案至此或點擊選取</p>
                <p style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>僅支援 .csv 格式檔案</p>
              </div>
              {csvFile && (
                <div style={{background: 'rgba(147, 51, 234, 0.1)', padding: '0.4rem 1rem', borderRadius: '4px', border: '1px solid rgba(147, 51, 234, 0.3)', fontSize: '0.85rem', color: 'var(--primary-hover)', display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                  <span>📄 {csvFile.name} ({(csvFile.size / 1024).toFixed(1)} KB)</span>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setCsvFile(null); }} style={{background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer', fontWeight: 'bold'}}>✕</button>
                </div>
              )}
            </div>

            <div className="input-group" style={{maxWidth: '300px'}}>
              <label htmlFor="csvEncoding">中文字元編碼</label>
              <select 
                id="csvEncoding"
                value={csvEncoding}
                onChange={(e) => setCsvEncoding(e.target.value)}
              >
                <option value="utf-8">UTF-8 (預設，適用於 Google 匯出等)</option>
                <option value="big5">Big5 (適用於 Excel 舊格式繁中檔案)</option>
              </select>
            </div>

            <button 
              type="submit" 
              className={`btn btn-primary ${loading || !csvFile ? 'btn-disabled' : ''}`}
              disabled={loading || !csvFile}
              style={{alignSelf: 'flex-start'}}
            >
              {loading ? '載入中...' : '匯入 CSV 檔案'}
            </button>
          </form>
        </div>
      )}

      {/* STEP 2: FIELD MAPPING */}
      {step === 2 && (
        <div className="glass-card">
          <div className="panel-header-actions" style={{borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem'}}>
            <div>
              <h2 style={{fontFamily: 'var(--font-heading)'}}>欄位對應與商品定價設定</h2>
              <p style={{fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.25rem'}}>
                來源：{sourceInfo?.type} | 檔案：{sourceInfo?.name} | 資料筆數：{sourceInfo?.rowsCount} 筆
              </p>
            </div>
            <button className="btn btn-secondary" onClick={() => setStep(1)}>
              ← 重新匯入來源
            </button>
          </div>

          <div className="mapping-grid">
            {/* Left: General Config */}
            <div className="mapping-sidebar">
              <div className="input-group">
                <label htmlFor="customerNameSelect" style={{fontWeight: '700'}}>1. 選擇顧客姓名欄位</label>
                <select 
                  id="customerNameSelect"
                  value={mappings.customerNameField}
                  onChange={handleCustomerFieldChange}
                >
                  <option value="">-- 請選擇 --</option>
                  {headers.map((h, i) => (
                    <option key={i} value={h}>{h}</option>
                  ))}
                </select>
              </div>

              <div className="input-group">
                <label htmlFor="pickupTimeSelect" style={{fontWeight: '700'}}>2. 選擇自取時間欄位 (選填)</label>
                <select 
                  id="pickupTimeSelect"
                  value={mappings.pickupTimeField}
                  onChange={handlePickupTimeFieldChange}
                >
                  <option value="">-- 請選擇 --</option>
                  {headers.map((h, i) => (
                    <option key={i} value={h}>{h}</option>
                  ))}
                </select>
                {!mappings.pickupTimeField && (
                  <div style={{
                    background: 'rgba(245, 158, 11, 0.1)', 
                    border: '1px solid rgba(245, 158, 11, 0.3)', 
                    borderRadius: '6px', 
                    padding: '0.6rem 0.75rem', 
                    marginTop: '0.5rem', 
                    fontSize: '0.8rem', 
                    color: '#d97706',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    lineHeight: '1.25'
                  }}>
                    <span>⚠️</span>
                    <span>未選擇時間欄位，將使用預設自取時間（19:00）</span>
                  </div>
                )}
              </div>

              <div style={{display: 'flex', flexDirection: 'column', gap: '0.5rem'}}>
                <label style={{fontWeight: '700'}}>3. 勾選為「商品」的欄位</label>
                <p style={{fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.5rem'}}>
                  勾選該欄位表示它代表某預購商品，系統將會統計各顧客此欄位的填寫數量。
                </p>
                <div style={{display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '350px', overflowY: 'auto', background: 'rgba(0,0,0,0.15)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)'}}>
                  {headers.filter(h => h !== mappings.customerNameField).map((header, index) => (
                    <label key={index} className="checkbox-label">
                      <input 
                        type="checkbox" 
                        checked={mappings.productFields.includes(header)}
                        onChange={(e) => handleProductCheckboxChange(header, e.target.checked)}
                      />
                      <span>{header}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Product Details Config */}
            <div style={{display: 'flex', flexDirection: 'column', gap: '1.25rem'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <h3 style={{fontSize: '1.1rem', fontFamily: 'var(--font-heading)'}}>
                  商品單價與分類設定 <span className="badge-count">{mappings.productFields.length} 個已選商品</span>
                </h3>
                
                {/* Batch Category Input */}
                {mappings.productFields.length > 0 && (
                  <div style={{display: 'flex', gap: '0.5rem', alignItems: 'center'}}>
                    <select 
                      id="batchCategorySelect" 
                      style={{padding: '0.4rem 0.75rem', fontSize: '0.85rem', width: '150px'}}
                    >
                      <option value="奶酪">奶酪</option>
                      <option value="不是奶酪">不是奶酪</option>
                    </select>
                    <button 
                      type="button" 
                      className="btn btn-secondary" 
                      style={{padding: '0.4rem 0.75rem', fontSize: '0.85rem'}}
                      onClick={() => {
                        const val = document.getElementById('batchCategorySelect').value;
                        handleBatchCategory(val);
                      }}
                    >
                      批次套用
                    </button>
                  </div>
                )}
              </div>

              {mappings.productFields.length === 0 ? (
                <div style={{textAlign: 'center', padding: '3rem', border: '1px dashed var(--border-color)', borderRadius: '12px', color: 'var(--text-muted)'}}>
                  請在左側勾選至少一個商品欄位，以展開價格設定。
                </div>
              ) : (
                <div className="product-settings-list">
                  {mappings.productFields.map((field) => {
                    const config = products[field] || { price: 0, category: '奶酪' };
                    return (
                      <div key={field} className="product-row-card">
                        <div className="product-row-header">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary-hover)" strokeWidth="2">
                            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
                            <line x1="7" y1="7" x2="7.01" y2="7"/>
                          </svg>
                          <span>{field}</span>
                        </div>
                        <div className="product-row-inputs">
                          <div className="input-group" style={{marginBottom: 0}}>
                            <label style={{fontSize: '0.75rem'}}>單價 (Price)</label>
                            <input 
                              type="number" 
                              min="0"
                              placeholder="0"
                              value={config.price}
                              onChange={(e) => handleProductConfigChange(field, 'price', e.target.value)}
                              style={{padding: '0.5rem'}}
                            />
                          </div>
                          <div className="input-group" style={{marginBottom: 0}}>
                            <label style={{fontSize: '0.75rem'}}>商品大類 (Category)</label>
                            <select 
                              value={config.category || '奶酪'}
                              onChange={(e) => handleProductConfigChange(field, 'category', e.target.value)}
                              style={{padding: '0.5rem'}}
                            >
                              <option value="奶酪">奶酪</option>
                              <option value="不是奶酪">不是奶酪</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div style={{marginTop: '1.5rem', display: 'flex', gap: '1rem'}}>
                <button className="btn btn-primary" onClick={proceedToStep3}>
                  確認並下一步 →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: TEMPLATE EDITING & DISCOUNT */}
      {step === 3 && (
        <div className="glass-card">
          <div className="panel-header-actions" style={{borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', marginBottom: '1.5rem'}}>
            <div>
              <h2 style={{fontFamily: 'var(--font-heading)'}}>設定訊息範本與執行計算</h2>
              <p style={{fontSize: '0.85rem', color: 'var(--text-secondary)'}}>
                買 10 送 1 折抵邏輯已啟用：同大類商品加總後，滿 10 件由最貴商品開始折抵。
              </p>
            </div>
            <button className="btn btn-secondary" onClick={() => setStep(2)}>
              ← 返回欄位設定
            </button>
          </div>

          <div className="template-grid">
            {/* Left: Template Editor */}
            <div style={{display: 'flex', flexDirection: 'column', gap: '1.5rem'}}>
              <div className="input-group" style={{marginBottom: 0}}>
                <label style={{fontWeight: '700', display: 'flex', justifyContent: 'space-between', width: '100%'}}>
                  <span>訊息範本編輯器</span>
                  <span style={{fontWeight: 'normal', fontSize: '0.8rem', color: 'var(--text-secondary)'}}>支援換行與變數替換</span>
                </label>
                <textarea 
                  ref={templateRef}
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  rows="12"
                  style={{fontSize: '0.95rem', fontFamily: 'monospace', lineHeight: '1.6'}}
                  placeholder="在此輸入範本內容..."
                />
              </div>

              <div>
                <label style={{fontWeight: '600', display: 'block', marginBottom: '0.5rem'}}>點擊以插入變數：</label>
                <div className="variable-buttons">
                  <span className="var-tag" onClick={() => insertVariable('顧客姓名')}>{"{{顧客姓名}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('訂單明細')}>{"{{訂單明細}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('總數量')}>{"{{總數量}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('總金額')}>{"{{總金額}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('折抵件數')}>{"{{折抵件數}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('自取日期')}>{"{{自取日期}}"}</span>
                  <span className="var-tag" onClick={() => insertVariable('自取時間')}>{"{{自取時間}}"}</span>
                </div>
              </div>

              <div style={{marginTop: '1rem'}}>
                <button 
                  className={`btn btn-primary ${loading ? 'btn-disabled' : ''}`}
                  onClick={handleCalculate}
                  disabled={loading}
                  style={{padding: '0.85rem 2rem'}}
                >
                  {loading ? '計算中...' : '💡 執行計算與批次生成'}
                </button>
              </div>
            </div>

            {/* Right: Summary Panel */}
            <div style={{background: 'rgba(255,255,255,0.015)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem'}}>
              <h3 style={{fontSize: '1.1rem', fontFamily: 'var(--font-heading)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem'}}>商品單價大綱與規則預覽</h3>
              
              <div style={{maxHeight: '400px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem'}}>
                {mappings.productFields.map(f => {
                  const conf = products[f] || { price: 0, category: '未分類' };
                  return (
                    <div key={f} style={{display: 'flex', justifyContent: 'space-between', background: 'rgba(255,255,255,0.01)', padding: '0.5rem 0.75rem', borderRadius: '6px', fontSize: '0.85rem'}}>
                      <span style={{fontWeight: '500'}}>{f}</span>
                      <div style={{display: 'flex', gap: '0.75rem'}}>
                        <span className="badge-category">{conf.category}</span>
                        <span style={{fontWeight: '700', color: 'white'}}>${conf.price}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{marginTop: 'auto', background: 'rgba(147, 51, 234, 0.05)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(147, 51, 234, 0.2)', fontSize: '0.85rem', color: 'var(--text-secondary)'}}>
                <strong style={{color: 'var(--primary-hover)', display: 'block', marginBottom: '0.25rem'}}>買10送1計算邏輯：</strong>
                同分類商品件數累加。滿10件送1件免費，折抵該分類中最貴的商品。若價格相同，系統將依商品名稱的字典順序排序以進行折抵。
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: CALCULATED RESULTS */}
      {step === 4 && (
        <div style={{display: 'flex', flexDirection: 'column', gap: '2rem'}}>
          {/* Top Panel Actions */}
          <div className="panel-header-actions" style={{background: 'var(--bg-card)', padding: '1rem 1.5rem', borderRadius: '12px', border: '1px solid var(--border-color)'}}>
            <div style={{display: 'flex', gap: '0.75rem'}}>
              <button className="btn btn-secondary" onClick={() => setStep(3)}>
                ← 修改訊息範本
              </button>
              <button className="btn btn-secondary" onClick={() => setStep(2)}>
                修改商品價格/大類
              </button>
              <button className="btn btn-danger" onClick={() => setStep(1)} style={{padding: '0.5rem 1rem'}}>
                重新匯入資料
              </button>
            </div>
            <div style={{display: 'flex', gap: '0.75rem'}}>
              <button className="btn btn-primary" onClick={copyAllMessages}>
                📋 複製全部確認訊息
              </button>
              <button className="btn btn-secondary" onClick={downloadAllMessages}>
                📥 下載全部確認訊息 (TXT)
              </button>
            </div>
          </div>

          {/* Quick Statistics Cards */}
          <div className="info-grid">
            <div className="info-card">
              <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>處理顧客總數</span>
              <span className="info-card-val">{results.length} 位</span>
            </div>
            <div className="info-card">
              <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>購買商品總數</span>
              <span className="info-card-val">{totalQty} 件</span>
            </div>
            <div className="info-card">
              <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>折扣前原始總金額</span>
              <span className="info-card-val" style={{fontSize: '1.5rem'}}>${totalOriginalAmount.toLocaleString()} 元</span>
            </div>
            <div className="info-card" style={{borderLeft: '4px solid var(--accent)'}}>
              <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>「買10送1」折抵金額</span>
              <span className="info-card-val" style={{background: 'linear-gradient(135deg, var(--accent-hover), #f472b6)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'}}>${totalDiscount.toLocaleString()} 元</span>
            </div>
            <div className="info-card" style={{borderLeft: '4px solid var(--success)'}}>
              <span style={{fontSize: '0.8rem', color: 'var(--text-secondary)'}}>應收總金額 (實付)</span>
              <span className="info-card-val" style={{background: 'linear-gradient(135deg, #10B981, #34D399)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'}}>${totalFinalAmount.toLocaleString()} 元</span>
            </div>
          </div>

          {/* Main Results Grid */}
          <div className="results-grid">
            {/* Left: Interactive Customer list Table */}
            <div className="glass-card results-table-panel">
              <h3 style={{fontSize: '1.1rem', fontFamily: 'var(--font-heading)', marginBottom: '1rem'}}>預購名單統計表</h3>
              
              <div className="search-input-wrapper">
                <input 
                  type="text" 
                  placeholder="搜尋顧客姓名..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{paddingLeft: '2.5rem'}}
                />
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--text-secondary)" strokeWidth="2" style={{position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)'}}>
                  <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
              </div>

              <div className="table-container" style={{maxHeight: '500px', margin: 0}}>
                <table>
                  <thead>
                    <tr>
                      <th>顧客姓名</th>
                      <th>件數</th>
                      <th>原價</th>
                      <th>實付額</th>
                      <th>免費折抵商品</th>
                      <th style={{textAlign: 'center'}}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((r, i) => (
                      <tr 
                        key={i} 
                        style={{
                          background: focusedCustomer === r.customerName ? 'rgba(147, 51, 234, 0.08)' : '',
                          borderLeft: focusedCustomer === r.customerName ? '3px solid var(--primary-hover)' : ''
                        }}
                      >
                        <td style={{fontWeight: '600'}}>{r.customerName}</td>
                        <td>{r.totalQuantity} 件</td>
                        <td style={{color: 'var(--text-secondary)', textDecoration: r.discountAmount > 0 ? 'line-through' : 'none'}}>
                          ${r.originalTotal}
                        </td>
                        <td style={{fontWeight: '700', color: 'black'}}>${r.finalTotal}</td>
                        <td>
                          {r.discountAmount > 0 ? (
                            <span className="badge-free-detail" title={r.freeItems}>
                              🎁 已折抵 ({r.freeItems.length > 15 ? `${r.freeItems.substring(0, 15)}...` : r.freeItems})
                            </span>
                          ) : (
                            <span style={{color: 'var(--text-muted)', fontSize: '0.8rem'}}>無</span>
                          )}
                        </td>
                        <td style={{textAlign: 'center'}}>
                          <button 
                            className="btn btn-secondary" 
                            style={{padding: '0.25rem 0.5rem', fontSize: '0.75rem'}}
                            onClick={() => {
                              setFocusedCustomer(r.customerName);
                              // Scroll into view the message card
                              const element = document.getElementById(`msg-card-${r.customerName}`);
                              if (element) {
                                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }
                            }}
                          >
                            檢視訊息
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredResults.length === 0 && (
                      <tr>
                        <td colSpan="6" style={{textAlign: 'center', padding: '2rem', color: 'var(--text-muted)'}}>無符合搜尋條件的顧客</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right: Message Cards View */}
            <div className="messages-list-panel">
              <h3 style={{fontSize: '1.1rem', fontFamily: 'var(--font-heading)', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <span>預覽訊息清單</span>
                {focusedCustomer && (
                  <span 
                    style={{fontSize: '0.8rem', color: 'var(--primary-hover)', cursor: 'pointer'}}
                    onClick={() => setFocusedCustomer(null)}
                  >
                    顯示全部
                  </span>
                )}
              </h3>

              {results.map((r, i) => {
                // If a customer is focused, only highlight it or skip others (let's keep all but highlight/scroll. Actually showing all but highlighting is nice, or we can filter them)
                const isFocused = focusedCustomer === r.customerName;
                if (focusedCustomer && !isFocused) return null;

                return (
                  <div 
                    id={`msg-card-${r.customerName}`}
                    key={i} 
                    className="message-card"
                    style={{
                      borderColor: isFocused ? 'var(--primary-hover)' : 'var(--border-color)',
                      boxShadow: isFocused ? '0 0 15px rgba(147, 51, 234, 0.2)' : 'none',
                      background: isFocused ? 'rgba(26, 24, 38, 0.95)' : 'rgba(255,255,255,0.02)'
                    }}
                  >
                    <div className="message-card-header">
                      <div style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                        <span className="customer-title">{r.customerName}</span>
                        {r.discountAmount > 0 && <span className="badge-discount">買10送1已套用</span>}
                      </div>
                      <div style={{display: 'flex', gap: '0.5rem'}}>
                        <button 
                          className="btn btn-secondary" 
                          style={{padding: '0.4rem 0.75rem', fontSize: '0.8rem'}}
                          onClick={() => copyToClipboard(r.message, r.customerName)}
                        >
                          📋 複製訊息
                        </button>
                      </div>
                    </div>
                    
                    <div className="message-text">
                      {r.message}
                    </div>

                    <div style={{display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.1)', padding: '0.5rem 0.75rem', borderRadius: '4px'}}>
                      <span>件數: {r.totalQuantity} 件</span>
                      <span>實付: ${r.finalTotal} {r.discountAmount > 0 && `(省 $${r.discountAmount})`}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
