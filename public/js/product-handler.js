async function loadProducts(productList) {
    const seasonToggle = document.getElementById('seasonToggle');
    const season = seasonToggle.value;
    let url = season === 'Summer' ? '/list/regular-products' : '/list/winter-products';

    try {
        const res = await fetch(url);
        const products = await res.json();

        productList.innerHTML = `<option value="">Select Product</option>`;
        products.forEach(product => {
            const option = document.createElement('option');
            option.value = product._id;
            option.textContent = product.name;
            productList.appendChild(option);
        });
    } catch (err) {
        console.error('Failed to fetch products:', err);
    }
}

async function ReloadProducts() {
    await loadProducts(document.getElementById('existingProduct'))
    await loadProducts(document.getElementById('removeProductSelect'))
    await loadProducts(document.getElementById('PrintProduct'))
}



// Create New Products------------------------------------------------------------------------------------------------------


const sizes = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46,"Free"];
const sizeSelect = document.getElementById('sizeSelect');

document.getElementById('productForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('productName').value.trim();
    const season = document.getElementById('seasonToggle').value;  // <-- get season
    console.log("Season :" + season)

    if (!name) {
        alert('Please enter a product name.');
        return;
    }

    const response = await fetch('/create-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, season })  // <-- send season too
    });

    const result = await response.json();
    alert(result.message || 'Product created!');

    document.getElementById('productForm').reset();
});

//Add to Products-----------------------------------------------------------------------------------------------------------

const addsizeSelect = document.getElementById('existingSize');
const productSelect = document.getElementById('existingProduct');


// When product is selected, load available sizes
productSelect.addEventListener('change', () => {
    addsizeSelect.innerHTML = `<option value="">Size</option>`;
    sizes.forEach(size => {
        const option = document.createElement('option');
        option.value = size;
        option.textContent = `Size ${size}`;
        addsizeSelect.appendChild(option);
    });
});

document.getElementById('addToProductForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const productId = productSelect.value;
    const size = addsizeSelect.value;
    const quantityToAdd = parseInt(document.getElementById('addQuantity').value);

    if (!productId || !size || isNaN(quantityToAdd) || quantityToAdd <= 0) {
        alert("Please fill all fields correctly.");
        return;
    }

    const res = await fetch(`/api/products/${productId}/add`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ size, quantityToAdd })
    });

    const result = await res.json();
    alert(result.message || 'Quantity updated successfully');

    // Reset
    document.getElementById('addToProductForm').reset();
    addsizeSelect.innerHTML = `<option value="">Select Size</option>`;
});

//Remove from Products-------------------------------------------------------------------------------------------------------


const removeProductSelect = document.getElementById('removeProductSelect');
const removeSizeSelect = document.getElementById('removeSizeSelect');

// Load sizes with current quantity
removeProductSelect.addEventListener('change', async () => {
    const productId = removeProductSelect.value;
    if (!productId) return;

    const res = await fetch(`/api/products/${productId}`);
    const product = await res.json();

    removeSizeSelect.innerHTML = `<option value="">Size</option>`;
    product.type.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.size;
        opt.textContent = `Size ${v.size} (${v.quantity} Avl.)`;
        removeSizeSelect.appendChild(opt);
    });
});

// Submit to delete quantity
document.getElementById('removeStockForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const productId = removeProductSelect.value;
    const size = removeSizeSelect.value;
    const quantityToRemove = parseInt(document.getElementById('removeQuantity').value);

    if (!productId || !size || isNaN(quantityToRemove) || quantityToRemove <= 0) {
        alert("Fill all fields correctly");
        return;
    }

    const res = await fetch(`/api/products/${productId}/remove`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ size, quantityToRemove })
    });

    const result = await res.json();
    alert(result.message || "Quantity removed");

    document.getElementById('removeStockForm').reset();
    removeSizeSelect.innerHTML = `<option value="">Select Size</option>`;
});

//Print Label------------------------------------------------------------------------------------------------------------------------
const printsize=document.getElementById("PrintSize")
document.getElementById("PrintProduct").addEventListener('change', () => {
    printsize.innerHTML = `<option value="">Size</option>`;
    sizes.forEach(size => {
        const option = document.createElement('option');
        option.value = size;
        option.textContent = `Size ${size}`;
        printsize.appendChild(option);
    });
});

 // 1) intercept your form submit
 document.getElementById('Print-Form')
 .addEventListener('submit', PrintLabel);


function LabelGenerate(name, size) {
    document.getElementById("print-area").style.display="flex";
    // 1) set the text
    const label = document.getElementById('label-content');
    label.innerHTML = `${name}<br>Size: ${size}`;

    // 2) clear out any existing QR
    const qrContainer = document.getElementById('labelQR');
    qrContainer.innerHTML = '';

    // 3) generate a new QR with the combined text
    new QRCode(qrContainer, {
        text: `${name} ${size}`,
        width: 65,    // match your container size
        height: 65,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });
}

  // 2) the print‑loop function
//   async function PrintLabel(e) {
//     e.preventDefault();
//     console.log("Step 1")
//     // grab product name & size from your selects
//     const prodSel = document.getElementById('PrintProduct');
//     const name = prodSel.options[prodSel.selectedIndex].text;
    
//     const sizeSel = document.getElementById('PrintSize');
//     const size = sizeSel.options[sizeSel.selectedIndex].text;
    
//     const qty = parseInt(document.getElementById('PrintQuantity').value, 10);
//     if (isNaN(qty) || qty < 1) return;

//     console.log("Step 2")
//       // 2a) your existing function does both text + QR
//       LabelGenerate(name, size);
    
//     // for each copy: regenerate label → wait for QR → print
//     for (let i = 0; i < qty; i++) {
//       // 2b) tiny pause to let the QR library finish drawing
//       await new Promise(res => setTimeout(res, 200));
//       // 2c) fire print; user will get a new dialog for each copy
//       window.print();
//     }
//   }

  async function PrintLabel(e) {
    e.preventDefault();
    console.log("Step 1")
    // grab product name & size from your selects
    const prodSel = document.getElementById('PrintProduct');
    const name = prodSel.options[prodSel.selectedIndex].text;
    
    const sizeSel = document.getElementById('PrintSize');
    const sizeText = sizeSel.options[sizeSel.selectedIndex].text;
    const size = sizeText.split(' ')[1]; 
    
    const qty = parseInt(document.getElementById('PrintQuantity').value, 10);
    if (isNaN(qty) || qty < 1) return;

    console.log("Step 2")
      // 2a) your existing function does both text + QR
      LabelGenerate(name, size);

       // Convert .print-area to image using html2canvas
    const labelArea = document.querySelector('.print-area');
    const canvas = await html2canvas(labelArea, {
        scale: 4, // Higher scale for better quality
        useCORS: true // if your QR or images are cross-origin
    });

    // Convert to Base64 image
    const imageData = canvas.toDataURL("image/png");

    console.log("Step 4: Image generated");

    // Do whatever you want with this image
    // For now: download it
    const link = document.createElement('a');
    link.href = imageData;
    link.download = `${name}_${size}_label.png`;
    link.click();

    console.log("Step 5: Image download triggered");
    document.getElementById("print-area").style.display="none";

  }
