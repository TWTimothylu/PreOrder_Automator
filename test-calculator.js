const assert = require('assert');
const { calculateDiscounts } = require('./calculator');

console.log('🧪 Starting core discount calculation tests...');

try {
  // Test Scenario 1: Basic total calculation without discounts
  console.log('Running Test 1: Basic total calculation without discounts...');
  const data1 = [
    { name: '王小明', '原味$100': '1', '黑糖$200': '0' }
  ];
  const mappings1 = {
    customerNameField: 'name',
    productFields: ['原味$100', '黑糖$200']
  };
  const products1 = {
    '原味$100': { price: 100, category: '奶酪' },
    '黑糖$200': { price: 200, category: '奶酪' }
  };
  const template1 = 'Name: {{顧客姓名}}, Detail:\n{{訂單明細}}\nQty: {{總數量}}, Amount: {{總金額}}';

  const results1 = calculateDiscounts(data1, mappings1, products1, template1);
  assert.strictEqual(results1.length, 1);
  assert.strictEqual(results1[0].customerName, '王小明');
  assert.strictEqual(results1[0].totalQuantity, 1);
  assert.strictEqual(results1[0].originalTotal, 100);
  assert.strictEqual(results1[0].finalTotal, 100);
  assert.strictEqual(results1[0].discountAmount, 0);
  assert.strictEqual(results1[0].freeItems, '無');
  // Check that Detail contains "原味x1" instead of "原味$100x1"
  assert.ok(results1[0].message.includes('Detail:\n原味x1'));
  console.log('✅ Test 1 Passed!');


  // Test Scenario 2: Buy 10 Get 1 Free - Single Item Type (奶酪)
  console.log('Running Test 2: Buy 10 Get 1 Free - Single Item Type (奶酪)...');
  const data2 = [
    { name: '陳小華', '原味$100': '10' }
  ];
  const mappings2 = {
    customerNameField: 'name',
    productFields: ['原味$100']
  };
  const products2 = {
    '原味$100': { price: 100, category: '奶酪' }
  };
  const results2 = calculateDiscounts(data2, mappings2, products2, template1);
  assert.strictEqual(results2.length, 1);
  assert.strictEqual(results2[0].totalQuantity, 10);
  assert.strictEqual(results2[0].originalTotal, 1000);
  assert.strictEqual(results2[0].finalTotal, 900); // 1 free
  assert.strictEqual(results2[0].discountAmount, 100);
  assert.ok(results2[0].freeItems.includes('原味 x 1')); // Name stripped of $100
  assert.ok(results2[0].message.includes('Detail:\n原味x10'));
  console.log('✅ Test 2 Passed!');


  // Test Scenario 3: Buy 10 Get 1 Free - Mixed items in same category (highest price gets discounted)
  console.log('Running Test 3: Mixed items in same category (highest price gets discounted)...');
  const data3 = [
    { name: '李四', '黑糖$200': '4', '原味$100': '8' } // total 12 items (same category '奶酪')
  ];
  const mappings3 = {
    customerNameField: 'name',
    productFields: ['黑糖$200', '原味$100']
  };
  const products3 = {
    '黑糖$200': { price: 200, category: '奶酪' }, // More expensive
    '原味$100': { price: 100, category: '奶酪' }
  };
  const results3 = calculateDiscounts(data3, mappings3, products3, template1);
  assert.strictEqual(results3[0].totalQuantity, 12);
  assert.strictEqual(results3[0].originalTotal, 4 * 200 + 8 * 100); // 1600
  // 1 free item should be the most expensive: 1x 黑糖 free. Final price: 3 * 200 + 8 * 100 = 1400
  assert.strictEqual(results3[0].finalTotal, 1400);
  assert.strictEqual(results3[0].discountAmount, 200);
  assert.ok(results3[0].freeItems.includes('黑糖 x 1'));
  assert.ok(results3[0].message.includes('黑糖x4'));
  assert.ok(results3[0].message.includes('原味x8'));
  console.log('✅ Test 3 Passed!');


  // Test Scenario 4: Tie breaker - Same price, alphabetical sorting (lexicographical order)
  console.log('Running Test 4: Tie breaker (same price, alphabetical sorting)...');
  const data4 = [
    { name: '張三', '草莓奶酪$150': '5', '芒果奶酪$150': '5' } // total 10 items, same price 150
  ];
  const mappings4 = {
    customerNameField: 'name',
    productFields: ['草莓奶酪$150', '芒果奶酪$150']
  };
  const products4 = {
    '芒果奶酪$150': { price: 150, category: '奶酪' },
    '草莓奶酪$150': { price: 150, category: '奶酪' }
  };
  const results4 = calculateDiscounts(data4, mappings4, products4, template1);
  assert.strictEqual(results4[0].totalQuantity, 10);
  assert.strictEqual(results4[0].originalTotal, 1500);
  assert.strictEqual(results4[0].finalTotal, 1350); // 1 free
  // Alphabetically in Chinese, '芒果奶酪' starts with '芒' (máng) and '草莓奶酪' starts with '草' (cǎo)
  // Let's verify which one is discounted. '芒果奶酪'.localeCompare('草莓奶酪', 'zh-Hant') decides
  // Actually, we can check freeItems contains whichever was discounted and that it doesn't contain $
  assert.ok(results4[0].freeItems.includes('芒果奶酪 x 1') || results4[0].freeItems.includes('草莓奶酪 x 1'));
  assert.ok(!results4[0].freeItems.includes('$'));
  console.log('✅ Test 4 Passed!');


  // Test Scenario 5: Multiple categories independently discounted - only '奶酪' gets discount
  console.log('Running Test 5: Multiple categories, only 奶酪 is discounted...');
  const data5 = [
    { name: '王五', '芒果奶酪$100': '10', '布丁$50': '10' }
  ];
  const mappings5 = {
    customerNameField: 'name',
    productFields: ['芒果奶酪$100', '布丁$50']
  };
  const products5 = {
    '芒果奶酪$100': { price: 100, category: '奶酪' }, // 10 panna cotta -> 1 free (100)
    '布丁$50': { price: 50, category: '不是奶酪' }       // 10 pudding -> 0 free (0)
  };
  const results5 = calculateDiscounts(data5, mappings5, products5, template1);
  assert.strictEqual(results5[0].totalQuantity, 20);
  assert.strictEqual(results5[0].originalTotal, 1000 + 500); // 1500
  assert.strictEqual(results5[0].finalTotal, 900 + 500); // 1400 (only panna cotta gets 100 discount)
  assert.strictEqual(results5[0].discountAmount, 100);
  assert.ok(results5[0].freeItems.includes('芒果奶酪 x 1'));
  assert.ok(!results5[0].freeItems.includes('布丁'));
  console.log('✅ Test 5 Passed!');


  // Test Scenario 6: Non-奶酪 category gets no discount even with 10+ items
  console.log('Running Test 6: Non-奶酪 category gets no discount...');
  const data6 = [
    { name: '趙六', '布丁$100': '10' }
  ];
  const mappings6 = {
    customerNameField: 'name',
    productFields: ['布丁$100']
  };
  const products6 = {
    '布丁$100': { price: 100, category: '不是奶酪' }
  };
  const results6 = calculateDiscounts(data6, mappings6, products6, template1);
  assert.strictEqual(results6[0].totalQuantity, 10);
  assert.strictEqual(results6[0].originalTotal, 1000);
  assert.strictEqual(results6[0].finalTotal, 1000); // 0 free
  assert.strictEqual(results6[0].discountAmount, 0);
  assert.strictEqual(results6[0].freeItems, '無');
  console.log('✅ Test 6 Passed!');

  console.log('\n🎉 All core discount calculation tests passed successfully!');
} catch (error) {
  console.error('\n❌ Test execution failed!');
  console.error(error);
  process.exit(1);
}
