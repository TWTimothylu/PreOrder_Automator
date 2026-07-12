const fs = require('fs');
const path = require('path');

console.log('🧪 Starting end-to-end backend integration tests...');

async function runTests() {
  const API_BASE = 'http://localhost:5000';
  let token = '';

  try {
    // 1. Test Login API
    console.log('Step 1: Logging in as admin...');
    const loginRes = await fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    
    if (!loginRes.ok) {
      throw new Error(`Login failed with status ${loginRes.status}`);
    }
    
    const loginData = await loginRes.json();
    token = loginData.token;
    console.log('✅ Login successful, token acquired.');

    // 2. Test CSV Upload API
    console.log('Step 2: Uploading mock_orders.csv...');
    
    // Read the mock CSV file content
    const csvPath = path.join(__dirname, 'mock_orders.csv');
    const csvContent = fs.readFileSync(csvPath);
    
    // Create FormData with a Blob for the file
    const formData = new FormData();
    const csvBlob = new Blob([csvContent], { type: 'text/csv' });
    formData.append('file', csvBlob, 'mock_orders.csv');
    formData.append('encoding', 'utf-8');

    const uploadRes = await fetch(`${API_BASE}/api/csv/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: formData
    });

    if (!uploadRes.ok) {
      const errorText = await uploadRes.text();
      throw new Error(`CSV Upload failed with status ${uploadRes.status}: ${errorText}`);
    }

    const uploadData = await uploadRes.json();
    console.log(`✅ CSV Upload successful. Parsed ${uploadData.data.length} rows.`);
    
    // Verify headers and data shape
    const expectedHeaders = ['姓名', '連帽衫$500', '短Tee$250', '筆記本$100'];
    for (const h of expectedHeaders) {
      if (!uploadData.headers.includes(h)) {
        throw new Error(`Missing expected header: ${h}`);
      }
    }
    console.log('✅ CSV headers verification passed.');

    // 3. Test Calculation API
    console.log('Step 3: Executing order discount calculation...');
    const mappings = {
      customerNameField: '姓名',
      productFields: ['連帽衫$500', '短Tee$250', '筆記本$100']
    };
    const products = {
      '連帽衫$500': { price: 500, category: '奶酪' },
      '短Tee$250': { price: 250, category: '奶酪' },
      '筆記本$100': { price: 100, category: '不是奶酪' }
    };
    const template = '哈囉 {{顧客姓名}}，您的確認訊息如下：\n{{訂單明細}}\n總數量：{{總數量}}，總金額：{{總金額}}';

    const calcRes = await fetch(`${API_BASE}/api/calculate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        data: uploadData.data,
        mappings,
        products,
        template
      })
    });

    if (!calcRes.ok) {
      const errorText = await calcRes.text();
      throw new Error(`Calculation failed with status ${calcRes.status}: ${errorText}`);
    }

    const calcData = await calcRes.json();
    const results = calcData.results;
    console.log(`✅ Calculation API successful. Generated ${results.length} results.`);

    // 4. Verify specific discount outputs
    // Customer 1: 王小明 -> 8 Hoodies (500), 4 Tees (250) -> total 12 "奶酪". Free = 1 (most expensive: Hoodie 500). 
    // Total = 8*500 + 4*250 = 5000. Discount = 500. Final = 4500.
    const ming = results.find(r => r.customerName === '王小明');
    if (!ming) throw new Error('Customer "王小明" not found in results');
    console.log('Verifying 王小明...');
    console.log(`- Qty: ${ming.totalQuantity} (Expected: 12)`);
    console.log(`- Orig total: ${ming.originalTotal} (Expected: 5000)`);
    console.log(`- Final total: ${ming.finalTotal} (Expected: 4500)`);
    console.log(`- Discount: ${ming.discountAmount} (Expected: 500)`);
    console.log(`- Free items: ${ming.freeItems} (Expected to contain "連帽衫")`);
    
    if (ming.totalQuantity !== 12 || ming.originalTotal !== 5000 || ming.finalTotal !== 4500 || ming.discountAmount !== 500) {
      throw new Error('王小明 calculations did not match expected values.');
    }
    
    // Customer 2: 李四 -> 1 Hoodie (500), 2 Tees (250) -> 3 "奶酪" (no discount)
    // 10 Notebooks (100) -> 10 "不是奶酪" -> no discount (0 free)
    // Total original: 1*500 + 2*250 + 10*100 = 2000.
    // Total final: 2000.
    // Discount = 0.
    const si = results.find(r => r.customerName === '李四');
    if (!si) throw new Error('Customer "李四" not found in results');
    console.log('Verifying 李四...');
    console.log(`- Qty: ${si.totalQuantity} (Expected: 13)`);
    console.log(`- Orig total: ${si.originalTotal} (Expected: 2000)`);
    console.log(`- Final total: ${si.finalTotal} (Expected: 2000)`);
    console.log(`- Discount: ${si.discountAmount} (Expected: 0)`);
    console.log(`- Free items: ${si.freeItems} (Expected to be "無")`);
    
    if (si.totalQuantity !== 13 || si.originalTotal !== 2000 || si.finalTotal !== 2000 || si.discountAmount !== 0) {
      throw new Error('李四 calculations did not match expected values.');
    }

    console.log('\n🎉 End-to-end backend integration tests completed successfully! Everything works!');
  } catch (err) {
    console.error('\n❌ Integration test failed!');
    console.error(err);
    process.exit(1);
  }
}

runTests();
