/**
 * Core order discount and message generation calculator
 */
function getNextWednesday() {
  // Get current time in UTC+8
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const tzOffset = 8; // UTC+8
  const today = new Date(utc + (3600000 * tzOffset));
  
  // Calculate days to next Wednesday
  let daysToAdd = (3 - today.getDay() + 7) % 7;
  if (daysToAdd === 0) {
    daysToAdd = 7;
  }
  
  const nextWed = new Date(today.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
  const month = nextWed.getMonth() + 1;
  const date = nextWed.getDate();
  return `${month}/${date}（三）`;
}

function extractTime(timeStr) {
  if (!timeStr) return '';
  const match = timeStr.match(/\d{1,2}:\d{2}/);
  if (match) {
    return match[0];
  }
  return timeStr.trim();
}

function calculateDiscounts(data, mappings, products, template) {
  const { customerNameField, productFields, pickupTimeField } = mappings;

  if (!customerNameField || !productFields || productFields.length === 0) {
    throw new Error('請完整設定欄位對應（顧客姓名與至少一個商品品項）');
  }

  // 1. Group records by customer
  const customerOrders = {};
  const customerRows = {};

  data.forEach(row => {
    const customerName = (row[customerNameField] || '').trim();
    if (!customerName) return;

    if (!customerOrders[customerName]) {
      customerOrders[customerName] = {};
      customerRows[customerName] = row;
      productFields.forEach(field => {
        customerOrders[customerName][field] = 0;
      });
    }

    productFields.forEach(field => {
      const qty = parseInt(row[field], 10) || 0;
      customerOrders[customerName][field] += qty;
    });
  });

  // 2. Process each customer
  const results = [];

  Object.keys(customerOrders).forEach(customerName => {
    const productQtys = customerOrders[customerName];
    
    // Group items by category
    const categoryGroups = {};

    productFields.forEach(field => {
      const qty = productQtys[field];
      if (qty <= 0) return;

      const prodConfig = products[field] || { price: 0, category: '奶酪' };
      const price = prodConfig.price || 0;
      const category = prodConfig.category || '奶酪';

      if (!categoryGroups[category]) {
        categoryGroups[category] = [];
      }

      // Add each single item to a flat list for sorting later
      for (let i = 0; i < qty; i++) {
        categoryGroups[category].push({
          name: field,
          originalPrice: price,
          finalPrice: price,
          isFree: false
        });
      }
    });

    let totalQty = 0;
    let originalTotal = 0;
    let finalTotal = 0;
    let totalFreeCount = 0;
    const orderDetails = [];
    const freeItemSummaries = [];

    // Calculate discounts category by category
    Object.keys(categoryGroups).forEach(category => {
      const items = categoryGroups[category];
      const categoryQty = items.length;
      totalQty += categoryQty;

      // Only '奶酪' qualifies for buy 10 get 1 free discount
      const freeCount = category === '奶酪' ? Math.floor(categoryQty / 10) : 0;

      // Sum original price
      items.forEach(item => {
        originalTotal += item.originalPrice;
      });

      if (freeCount > 0) {
        // Sort items:
        // 1. originalPrice descending (higher price first)
        // 2. name alphabetically (dictionary order, as tie-breaker)
        items.sort((a, b) => {
          if (b.originalPrice !== a.originalPrice) {
            return b.originalPrice - a.originalPrice;
          }
          return a.name.localeCompare(b.name, 'zh-Hant');
        });

        // Discount the top freeCount items
        for (let i = 0; i < freeCount && i < items.length; i++) {
          items[i].finalPrice = 0;
          items[i].isFree = true;
        }
      }

      // Sum final price and group for message listing
      const itemSummaryMap = {};
      items.forEach(item => {
        finalTotal += item.finalPrice;
        
        if (!itemSummaryMap[item.name]) {
          itemSummaryMap[item.name] = { qty: 0, freeQty: 0, price: item.originalPrice };
        }
        itemSummaryMap[item.name].qty++;
        if (item.isFree) {
          itemSummaryMap[item.name].freeQty++;
          totalFreeCount++;
        }
      });

      // Format order details for this category (format: NamexQty)
      Object.keys(itemSummaryMap).forEach(name => {
        const summary = itemSummaryMap[name];
        const displayName = name.split('$')[0];
        let detailStr = `${displayName}x${summary.qty}`;
        if (summary.freeQty > 0) {
          freeItemSummaries.push(`${displayName} x ${summary.freeQty}`);
        }
        orderDetails.push(detailStr);
      });
    });

    // Format detail message
    const detailMessage = orderDetails.join('\n');

    // 3. Render template
    const selfPickupDate = getNextWednesday();
    const customerRow = customerRows[customerName] || {};
    const rawTime = pickupTimeField ? customerRow[pickupTimeField] : '';
    const selfPickupTime = extractTime(rawTime) || '19:00';

    let message = template
      .replace(/\{\{顧客姓名\}\}/g, customerName)
      .replace(/\{\{訂單明細\}\}/g, detailMessage)
      .replace(/\{\{總數量\}\}/g, totalQty.toString())
      .replace(/\{\{總金額\}\}/g, finalTotal.toString())
      .replace(/\{\{折抵件數\}\}/g, totalFreeCount.toString())
      .replace(/\{\{自取日期\}\}/g, selfPickupDate)
      .replace(/\{\{自取時間\}\}/g, selfPickupTime);

    results.push({
      customerName,
      totalQuantity: totalQty,
      originalTotal,
      discountAmount: originalTotal - finalTotal,
      finalTotal,
      freeItems: freeItemSummaries.join(', ') || '無',
      message
    });
  });

  return results;
}

module.exports = { calculateDiscounts };
