class NightMarketGame {
    constructor() {
        this.gameState = null;
        this.products = {};
        this.selectedCustomerId = null;
        this.selectedProductId = null;
        this.selectedReadyOrderId = null;
        this.gameLoop = null;
        this.lastUpdate = Date.now();
        this.isGameRunning = false;
        
        this.init();
    }

    init() {
        this.cacheElements();
        this.bindEvents();
        this.loadProducts();
        this.checkLastGame();
    }

    cacheElements() {
        this.elements = {
            startOverlay: document.getElementById('start-overlay'),
            resultOverlay: document.getElementById('result-overlay'),
            btnStart: document.getElementById('btn-start'),
            btnRestart: document.getElementById('btn-restart'),
            btnPrepare: document.getElementById('btn-prepare'),
            btnDeliver: document.getElementById('btn-deliver'),
            
            income: document.getElementById('income'),
            reputation: document.getElementById('reputation'),
            reputationFill: document.getElementById('reputation-fill'),
            served: document.getElementById('served'),
            lost: document.getElementById('lost'),
            timer: document.getElementById('timer'),
            
            productsGrid: document.getElementById('products-grid'),
            queueContainer: document.getElementById('queue-container'),
            stockList: document.getElementById('stock-list'),
            preparingList: document.getElementById('preparing-list'),
            readyList: document.getElementById('ready-list'),
            
            selectedInfo: document.getElementById('selected-info'),
            toastContainer: document.getElementById('toast-container'),
            
            lastGameSection: document.getElementById('last-game-section'),
            lastGameStats: document.getElementById('last-game-stats'),
            
            resultIncome: document.getElementById('result-income'),
            resultServed: document.getElementById('result-served'),
            resultLost: document.getElementById('result-lost'),
            resultReputation: document.getElementById('result-reputation'),
            resultRating: document.getElementById('result-rating')
        };
    }

    bindEvents() {
        this.elements.btnStart.addEventListener('click', () => this.startGame());
        this.elements.btnRestart.addEventListener('click', () => this.restartGame());
        this.elements.btnPrepare.addEventListener('click', () => this.prepareOrder());
        this.elements.btnDeliver.addEventListener('click', () => this.deliverOrder());
    }

    async loadProducts() {
        try {
            const response = await fetch('/api/products');
            this.products = await response.json();
            this.renderProducts();
        } catch (error) {
            console.error('加载商品失败:', error);
            this.showToast('加载商品失败，请刷新页面重试', 'error');
        }
    }

    async checkLastGame() {
        try {
            const response = await fetch('/api/game/last');
            const lastGame = await response.json();
            
            if (lastGame && lastGame.timestamp) {
                this.elements.lastGameSection.style.display = 'block';
                this.elements.lastGameStats.innerHTML = `
                    <div class="last-stat">
                        <span class="last-stat-label">收入</span>
                        <span class="last-stat-value">¥${lastGame.income}</span>
                    </div>
                    <div class="last-stat">
                        <span class="last-stat-label">服务人数</span>
                        <span class="last-stat-value">${lastGame.customers_served}</span>
                    </div>
                    <div class="last-stat">
                        <span class="last-stat-label">流失人数</span>
                        <span class="last-stat-value">${lastGame.customers_lost}</span>
                    </div>
                    <div class="last-stat">
                        <span class="last-stat-label">口碑</span>
                        <span class="last-stat-value">${lastGame.reputation}</span>
                    </div>
                `;
            }
        } catch (error) {
            console.error('检查上一局游戏失败:', error);
        }
    }

    async startGame() {
        try {
            const response = await fetch('/api/game/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const result = await response.json();
            
            if (result.success) {
                this.elements.startOverlay.style.display = 'none';
                this.isGameRunning = true;
                this.lastUpdate = Date.now();
                this.clearSelections();
                this.gameLoop = setInterval(() => this.update(), 100);
                this.showToast('游戏开始！快去接待顾客吧！', 'success');
                this.updateUI();
            }
        } catch (error) {
            console.error('开始游戏失败:', error);
            this.showToast('开始游戏失败，请重试', 'error');
        }
    }

    async restartGame() {
        this.elements.resultOverlay.style.display = 'none';
        this.elements.startOverlay.style.display = 'flex';
        this.clearSelections();
        this.checkLastGame();
    }

    clearSelections() {
        this.selectedCustomerId = null;
        this.selectedProductId = null;
        this.selectedReadyOrderId = null;
        document.querySelectorAll('.customer-card').forEach(c => c.classList.remove('selected'));
        document.querySelectorAll('.product-card').forEach(c => c.classList.remove('selected'));
        document.querySelectorAll('.ready-item').forEach(i => i.classList.remove('selected'));
    }

    async update() {
        if (!this.isGameRunning) return;
        
        const now = Date.now();
        const deltaTime = (now - this.lastUpdate) / 1000;
        this.lastUpdate = now;
        
        try {
            const response = await fetch('/api/game/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ delta_time: deltaTime })
            });
            const result = await response.json();
            
            if (result.game_over) {
                this.endGame(result.result);
                return;
            }
            
            if (result.state) {
                const prevQueue = this.gameState?.queue || [];
                const prevQueueIds = prevQueue.map(c => c.id);
                const newQueueIds = result.state.queue.map(c => c.id);
                const newCustomers = result.state.queue.filter(c => !prevQueueIds.includes(c.id));
                
                this.gameState = result.state;
                
                this.validateSelections();
                
                if (newCustomers.length > 0) {
                    newCustomers.forEach(c => {
                        this.showToast(`${c.name} 来到了摊位！`, 'info');
                    });
                }
                
                if (result.customers_lost > 0) {
                    this.showToast(`${result.customers_lost} 位顾客等不及离开了...`, 'error');
                }
                
                if (result.orders_ready > 0) {
                    this.showToast('有订单制作完成了！', 'success');
                }
                
                this.updateUI();
            }
        } catch (error) {
            console.error('更新游戏状态失败:', error);
        }
    }

    validateSelections() {
        if (this.selectedCustomerId) {
            const customer = this.gameState.queue.find(c => c.id === this.selectedCustomerId);
            if (!customer) {
                this.selectedCustomerId = null;
                document.querySelectorAll('.customer-card').forEach(c => c.classList.remove('selected'));
            }
        }
        
        if (this.selectedReadyOrderId) {
            const order = this.gameState.ready_orders.find(o => o.id === this.selectedReadyOrderId);
            if (!order) {
                this.selectedReadyOrderId = null;
                document.querySelectorAll('.ready-item').forEach(i => i.classList.remove('selected'));
            }
        }
        
        if (this.selectedProductId) {
            const stock = this.gameState.stock[this.selectedProductId] || 0;
            if (stock <= 0) {
                this.selectedProductId = null;
                document.querySelectorAll('.product-card').forEach(c => c.classList.remove('selected'));
            }
        }
    }

    endGame(result) {
        this.isGameRunning = false;
        clearInterval(this.gameLoop);
        
        this.elements.resultIncome.textContent = `¥${result.income}`;
        this.elements.resultServed.textContent = result.customers_served;
        this.elements.resultLost.textContent = result.customers_lost;
        this.elements.resultReputation.textContent = result.reputation;
        
        let ratingClass = 'poor';
        let ratingText = '再接再厉';
        
        if (result.income >= 200 && result.reputation >= 70) {
            ratingClass = 'excellent';
            ratingText = '🌟 优秀摊主！生意兴隆！';
        } else if (result.income >= 150 && result.reputation >= 50) {
            ratingClass = 'good';
            ratingText = '👍 不错！顾客们都很满意！';
        } else if (result.income >= 80) {
            ratingClass = 'average';
            ratingText = '😐 一般般，还需要努力哦';
        } else {
            ratingClass = 'poor';
            ratingText = '😢 需要多加练习呢';
        }
        
        this.elements.resultRating.innerHTML = `<span class="rating-text ${ratingClass}">${ratingText}</span>`;
        this.elements.resultOverlay.style.display = 'flex';
    }

    updateUI() {
        if (!this.gameState) return;
        
        this.elements.income.textContent = `¥${this.gameState.income}`;
        this.elements.reputation.textContent = this.gameState.reputation;
        this.elements.reputationFill.style.width = `${this.gameState.reputation}%`;
        this.elements.served.textContent = this.gameState.customers_served;
        this.elements.lost.textContent = this.gameState.customers_lost;
        
        const minutes = Math.floor(this.gameState.time_left / 60);
        const seconds = Math.floor(this.gameState.time_left % 60);
        this.elements.timer.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        
        const timerStat = this.elements.timer.closest('.stat-item');
        if (this.gameState.time_left < 30) {
            timerStat.classList.add('warning');
        } else {
            timerStat.classList.remove('warning');
        }
        
        this.renderStock(this.gameState.stock);
        this.renderQueue(this.gameState.queue);
        this.renderPreparing(this.gameState.preparing_orders);
        this.renderReady(this.gameState.ready_orders);
        this.updateProducts();
        this.updateButtons();
        this.updateSelectedInfo();
    }

    renderProducts() {
        this.elements.productsGrid.innerHTML = '';
        
        for (const [id, product] of Object.entries(this.products)) {
            const productIcons = {
                '1': '🧀',
                '2': '🍢',
                '3': '🌮',
                '4': '🧋',
                '5': '🍗',
                '6': '🐙'
            };
            
            const card = document.createElement('div');
            card.className = 'product-card';
            card.dataset.productId = id;
            card.innerHTML = `
                <div class="product-icon">${productIcons[id] || '🍜'}</div>
                <div class="product-name">${product.name}</div>
                <div class="product-price">¥${product.price}</div>
                <div class="product-cook-time">⏱ ${product.cook_time}秒</div>
            `;
            
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.selectProduct(id, card);
            });
            this.elements.productsGrid.appendChild(card);
        }
    }

    updateProducts() {
        if (!this.gameState) return;
        
        const cards = this.elements.productsGrid.querySelectorAll('.product-card');
        cards.forEach(card => {
            const productId = card.dataset.productId;
            const stock = this.gameState.stock[productId] || 0;
            
            if (stock <= 0) {
                card.classList.add('out-of-stock');
            } else {
                card.classList.remove('out-of-stock');
            }
            
            if (this.selectedProductId === productId) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
    }

    renderStock(stock) {
        this.elements.stockList.innerHTML = '';
        
        for (const [id, count] of Object.entries(stock)) {
            const product = this.products[id];
            if (!product) continue;
            
            const item = document.createElement('div');
            item.className = 'stock-item';
            item.innerHTML = `
                <span class="stock-name">${product.name}</span>
                <span class="stock-count ${count <= 3 ? 'low' : ''}">${count}</span>
            `;
            this.elements.stockList.appendChild(item);
        }
    }

    renderQueue(customers) {
        if (customers.length === 0) {
            this.elements.queueContainer.innerHTML = `
                <div class="empty-queue">
                    <p>等待顾客中...</p>
                </div>
            `;
            return;
        }
        
        this.elements.queueContainer.innerHTML = '';
        
        customers.forEach(customer => {
            const card = document.createElement('div');
            card.className = 'customer-card';
            card.dataset.customerId = customer.id;
            
            if (this.selectedCustomerId === customer.id) {
                card.classList.add('selected');
            }
            
            const waitPercentage = customer.wait_percentage;
            const isUrgent = waitPercentage < 30;
            
            card.innerHTML = `
                <div class="customer-header">
                    <div class="customer-info">
                        <span class="customer-avatar">${customer.avatar}</span>
                        <span class="customer-name">${customer.name}</span>
                    </div>
                    <span class="wait-time-display">
                        ${customer.remaining_wait.toFixed(1)}秒
                    </span>
                </div>
                <div class="customer-order">
                    ${customer.order.map(pid => `
                        <span class="order-item">${this.products[pid]?.name || '?'}</span>
                    `).join('')}
                </div>
                <div class="wait-time-bar">
                    <div class="wait-time-fill ${isUrgent ? 'urgent' : ''}" 
                         style="width: ${waitPercentage}%"></div>
                </div>
            `;
            
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.selectCustomer(customer.id, card);
            });
            this.elements.queueContainer.appendChild(card);
        });
    }

    renderPreparing(orders) {
        if (orders.length === 0) {
            this.elements.preparingList.innerHTML = `
                <div class="empty-preparing">
                    <p>暂无制作中的订单</p>
                </div>
            `;
            return;
        }
        
        this.elements.preparingList.innerHTML = '';
        
        orders.forEach(order => {
            const item = document.createElement('div');
            item.className = 'preparing-item';
            item.innerHTML = `
                <div class="order-header">
                    <span class="order-product">${order.product.name}</span>
                    <span class="order-customer">→ ${order.customer_name}</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${order.progress}%"></div>
                </div>
            `;
            this.elements.preparingList.appendChild(item);
        });
    }

    renderReady(orders) {
        if (orders.length === 0) {
            this.elements.readyList.innerHTML = `
                <div class="empty-ready">
                    <p>暂无已完成的订单</p>
                </div>
            `;
            return;
        }
        
        this.elements.readyList.innerHTML = '';
        
        orders.forEach(order => {
            const item = document.createElement('div');
            item.className = 'ready-item';
            item.dataset.orderId = order.id;
            
            if (this.selectedReadyOrderId === order.id) {
                item.classList.add('selected');
            }
            
            item.innerHTML = `
                <div class="order-header">
                    <span class="order-product">✅ ${order.product.name}</span>
                    <span class="order-customer">给 ${order.customer_name}</span>
                </div>
            `;
            
            item.addEventListener('click', (e) => {
                e.stopPropagation();
                this.selectReadyOrder(order.id, item);
            });
            this.elements.readyList.appendChild(item);
        });
    }

    selectCustomer(customerId, card) {
        if (!this.isGameRunning) {
            this.showToast('请先开始游戏', 'warning');
            return;
        }
        
        if (this.selectedCustomerId === customerId) {
            this.selectedCustomerId = null;
            card.classList.remove('selected');
        } else {
            this.selectedCustomerId = customerId;
            document.querySelectorAll('.customer-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
        }
        
        this.showToast(`已选择顾客: ${card.querySelector('.customer-name').textContent}`, 'info');
        this.updateSelectedInfo();
        this.updateButtons();
    }

    selectProduct(productId, card) {
        if (!this.isGameRunning) {
            this.showToast('请先开始游戏', 'warning');
            return;
        }
        
        const stock = this.gameState?.stock?.[productId] || 0;
        if (stock <= 0) {
            this.showToast(`${this.products[productId].name} 库存不足！`, 'error');
            return;
        }
        
        if (this.selectedProductId === productId) {
            this.selectedProductId = null;
            card.classList.remove('selected');
        } else {
            this.selectedProductId = productId;
            document.querySelectorAll('.product-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
        }
        
        this.showToast(`已选择商品: ${this.products[productId].name}`, 'info');
        this.updateSelectedInfo();
        this.updateButtons();
    }

    selectReadyOrder(orderId, item) {
        if (!this.isGameRunning) {
            this.showToast('请先开始游戏', 'warning');
            return;
        }
        
        if (this.selectedReadyOrderId === orderId) {
            this.selectedReadyOrderId = null;
            item.classList.remove('selected');
        } else {
            this.selectedReadyOrderId = orderId;
            document.querySelectorAll('.ready-item').forEach(i => i.classList.remove('selected'));
            item.classList.add('selected');
        }
        
        this.showToast('已选择已完成订单', 'info');
        this.updateSelectedInfo();
        this.updateButtons();
    }

    updateSelectedInfo() {
        let infoHtml = '';
        
        if (!this.isGameRunning) {
            infoHtml = `<span class="info-hint">请点击"开始游戏"按钮开始游戏</span>`;
            this.elements.selectedInfo.innerHTML = `<p>${infoHtml}</p>`;
            return;
        }
        
        if (this.selectedReadyOrderId) {
            const order = this.gameState?.ready_orders?.find(o => o.id === this.selectedReadyOrderId);
            if (order) {
                if (this.selectedCustomerId) {
                    const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
                    if (customer) {
                        if (order.customer_id === customer.id) {
                            if (customer.order.includes(order.product_id)) {
                                infoHtml = `<span class="info-success">✅ 准备就绪！点击"交付"将 ${order.product.name} 交给 ${customer.name}</span>`;
                            } else {
                                infoHtml = `<span class="info-warning">⚠️ ${customer.name} 已经完成了这个订单</span>`;
                            }
                        } else {
                            infoHtml = `<span class="info-error">⚠️ 不对！这份 ${order.product.name} 是给 ${order.customer_name} 的，不是 ${customer.name} 的</span>`;
                        }
                    }
                } else {
                    const matchingCustomer = this.gameState?.queue?.find(c => c.id === order.customer_id);
                    if (matchingCustomer) {
                        infoHtml = `已选订单: <strong>${order.product.name}</strong><br>`;
                        infoHtml += `<span class="info-hint">请点击顾客 <strong>${order.customer_name}</strong> 完成交付</span>`;
                    } else {
                        infoHtml = `<span class="info-error">⚠️ ${order.customer_name} 已经离开了</span>`;
                    }
                }
            }
        } else if (this.selectedCustomerId) {
            const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
            if (customer) {
                const orderItems = customer.order.map(pid => this.products[pid]?.name || '?').join('、');
                
                if (this.selectedProductId) {
                    const product = this.products[this.selectedProductId];
                    if (product) {
                        const hasOrder = customer.order.includes(this.selectedProductId);
                        if (hasOrder) {
                            infoHtml = `<span class="info-success">✅ 准备就绪！点击"制作"为 ${customer.name} 制作 ${product.name}</span>`;
                        } else {
                            infoHtml = `<span class="info-warning">⚠️ ${customer.name} 没有点 ${product.name}，他点的是：${orderItems}</span>`;
                        }
                    }
                } else {
                    infoHtml = `已选顾客: <strong>${customer.name}</strong><br>`;
                    infoHtml += `<span class="info-hint">订单: ${orderItems}</span><br>`;
                    infoHtml += `<span class="info-hint">请从菜单选择商品</span>`;
                }
            }
        } else if (this.selectedProductId) {
            const product = this.products[this.selectedProductId];
            if (product) {
                infoHtml = `已选商品: <strong>${product.name}</strong> (¥${product.price})<br>`;
                const matchingCustomers = this.gameState?.queue?.filter(c => c.order.includes(this.selectedProductId)) || [];
                if (matchingCustomers.length > 0) {
                    const names = matchingCustomers.map(c => c.name).join('、');
                    infoHtml += `<span class="info-hint">点了这份的顾客: ${names}</span><br>`;
                    infoHtml += `<span class="info-hint">请点击顾客后再制作</span>`;
                } else {
                    infoHtml += `<span class="info-hint">当前没有顾客点这份商品</span>`;
                }
            }
        } else {
            infoHtml = `<span class="info-hint">💡 操作提示：点击顾客 或 点击商品，然后继续选择</span>`;
        }
        
        this.elements.selectedInfo.innerHTML = `<p>${infoHtml}</p>`;
    }

    updateButtons() {
        let canPrepare = false;
        let canDeliver = false;
        
        if (this.selectedCustomerId && this.selectedProductId && this.isGameRunning) {
            const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
            if (customer && customer.order.includes(this.selectedProductId)) {
                const stock = this.gameState?.stock?.[this.selectedProductId] || 0;
                canPrepare = stock > 0;
            }
        }
        
        if (this.selectedReadyOrderId && this.selectedCustomerId && this.isGameRunning) {
            const order = this.gameState?.ready_orders?.find(o => o.id === this.selectedReadyOrderId);
            const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
            if (order && customer && order.customer_id === customer.id) {
                canDeliver = true;
            }
        }
        
        this.elements.btnPrepare.disabled = !canPrepare;
        this.elements.btnDeliver.disabled = !canDeliver;
    }

    async prepareOrder() {
        if (!this.selectedCustomerId || !this.selectedProductId) {
            this.showToast('请先选择顾客和商品', 'warning');
            return;
        }
        
        const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
        if (!customer) {
            this.showToast('顾客不在队列中', 'error');
            this.selectedCustomerId = null;
            this.updateUI();
            return;
        }
        
        if (!customer.order.includes(this.selectedProductId)) {
            this.showToast(`${customer.name} 没有点 ${this.products[this.selectedProductId].name}`, 'error');
            return;
        }
        
        const stock = this.gameState.stock[this.selectedProductId] || 0;
        if (stock <= 0) {
            this.showToast(`${this.products[this.selectedProductId].name} 库存不足！`, 'error');
            return;
        }
        
        try {
            const response = await fetch('/api/order/prepare', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_id: this.selectedProductId,
                    customer_id: this.selectedCustomerId
                })
            });
            const result = await response.json();
            
            if (result.success) {
                this.showToast(result.message, 'success');
                
                this.gameState.stock[this.selectedProductId] -= 1;
                
                if (result.order) {
                    this.gameState.preparing_orders.push(result.order);
                }
                
                this.selectedProductId = null;
                document.querySelectorAll('.product-card').forEach(c => c.classList.remove('selected'));
                
                this.updateUI();
            } else {
                this.showToast(result.message, 'error');
            }
        } catch (error) {
            console.error('制作订单失败:', error);
            this.showToast('制作订单失败，请重试', 'error');
        }
    }

    async deliverOrder() {
        if (!this.selectedReadyOrderId || !this.selectedCustomerId) {
            this.showToast('请先选择已完成的订单和顾客', 'warning');
            return;
        }
        
        const order = this.gameState?.ready_orders?.find(o => o.id === this.selectedReadyOrderId);
        if (!order) {
            this.showToast('订单不存在', 'error');
            this.selectedReadyOrderId = null;
            this.updateUI();
            return;
        }
        
        const customer = this.gameState?.queue?.find(c => c.id === this.selectedCustomerId);
        if (!customer) {
            this.showToast('顾客不在队列中', 'error');
            this.selectedCustomerId = null;
            this.updateUI();
            return;
        }
        
        if (order.customer_id !== customer.id) {
            this.showToast(`这份 ${order.product.name} 是给 ${order.customer_name} 的，不是 ${customer.name} 的！`, 'error');
            return;
        }
        
        try {
            const response = await fetch('/api/order/deliver', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    order_id: this.selectedReadyOrderId,
                    customer_id: this.selectedCustomerId
                })
            });
            const result = await response.json();
            
            if (result.success) {
                this.showToast(result.message, 'success');
                
                if (result.current_state) {
                    this.gameState = result.current_state;
                } else {
                    if (result.income !== undefined) {
                        this.gameState.income = result.income;
                    }
                    if (result.reputation !== undefined) {
                        this.gameState.reputation = result.reputation;
                    }
                    
                    const orderIndex = this.gameState.ready_orders.findIndex(o => o.id === this.selectedReadyOrderId);
                    if (orderIndex !== -1) {
                        this.gameState.ready_orders.splice(orderIndex, 1);
                    }
                    
                    const customerOrderIndex = customer.order.indexOf(order.product_id);
                    if (customerOrderIndex !== -1) {
                        customer.order.splice(customerOrderIndex, 1);
                    }
                    
                    if (result.customer_served) {
                        this.gameState.customers_served += 1;
                        const custIndex = this.gameState.queue.findIndex(c => c.id === this.selectedCustomerId);
                        if (custIndex !== -1) {
                            this.gameState.queue.splice(custIndex, 1);
                        }
                    }
                }
                
                this.selectedReadyOrderId = null;
                
                if (result.customer_served) {
                    this.selectedCustomerId = null;
                }
                
                document.querySelectorAll('.ready-item').forEach(i => i.classList.remove('selected'));
                if (result.customer_served) {
                    document.querySelectorAll('.customer-card').forEach(c => c.classList.remove('selected'));
                }
                
                this.updateUI();
            } else {
                this.showToast(result.message, 'error');
                
                if (result.current_state) {
                    this.gameState = result.current_state;
                } else if (result.reputation_change) {
                    this.gameState.reputation = Math.max(0, this.gameState.reputation + result.reputation_change);
                    
                    if (result.message.includes('已经离开了')) {
                        const orderIndex = this.gameState.ready_orders.findIndex(o => o.id === this.selectedReadyOrderId);
                        if (orderIndex !== -1) {
                            this.gameState.ready_orders.splice(orderIndex, 1);
                        }
                        this.selectedReadyOrderId = null;
                    }
                }
                
                this.updateUI();
            }
        } catch (error) {
            console.error('交付订单失败:', error);
            this.showToast('交付订单失败，请重试', 'error');
        }
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        this.elements.toastContainer.appendChild(toast);
        
        setTimeout(() => {
            if (toast.parentNode) {
                toast.parentNode.removeChild(toast);
            }
        }, 3000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new NightMarketGame();
});
