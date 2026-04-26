from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import json
import os
from datetime import datetime
import random
import uuid

app = Flask(__name__)
CORS(app)

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

LAST_GAME_FILE = os.path.join(DATA_DIR, 'last_game.json')

PRODUCTS = {
    '1': {'id': '1', 'name': '臭豆腐', 'price': 8, 'cook_time': 3, 'stock_needed': 1},
    '2': {'id': '2', 'name': '烤串', 'price': 5, 'cook_time': 2, 'stock_needed': 1},
    '3': {'id': '3', 'name': '手抓饼', 'price': 6, 'cook_time': 2.5, 'stock_needed': 1},
    '4': {'id': '4', 'name': '珍珠奶茶', 'price': 10, 'cook_time': 1, 'stock_needed': 1},
    '5': {'id': '5', 'name': '炸鸡腿', 'price': 12, 'cook_time': 4, 'stock_needed': 1},
    '6': {'id': '6', 'name': '章鱼小丸子', 'price': 15, 'cook_time': 3.5, 'stock_needed': 1}
}

INITIAL_STOCK = {
    '1': 15,
    '2': 20,
    '3': 18,
    '4': 12,
    '5': 10,
    '6': 8
}

CUSTOMER_NAMES = ['小明', '小红', '小华', '小丽', '小刚', '小美', '阿强', '阿花', '大明', '小芳', '阿杰', '阿玲']
CUSTOMER_AVATARS = ['👨', '👩', '👦', '👧', '👴', '👵', '🧑', '👱', '👲', '👳', '👮', '👷', '💂', '🕵', '🧑‍⚕️', '👨‍🍳']

GAME_DURATION = 300

class GameState:
    def __init__(self):
        self.reset()
    
    def reset(self):
        self.game_id = str(uuid.uuid4())
        self.is_playing = False
        self.time_left = GAME_DURATION
        self.income = 0
        self.reputation = 50
        self.customers_served = 0
        self.customers_lost = 0
        self.stock = INITIAL_STOCK.copy()
        self.queue = []
        self.preparing_orders = []
        self.ready_orders = []
        self.selected_product = None
        self.start_time = None
        self.next_customer_id = 1
        self.last_customer_spawn = 0
        self.game_over = False
    
    def to_dict(self):
        return {
            'game_id': self.game_id,
            'is_playing': self.is_playing,
            'time_left': self.time_left,
            'income': self.income,
            'reputation': self.reputation,
            'customers_served': self.customers_served,
            'customers_lost': self.customers_lost,
            'stock': self.stock,
            'queue': [c.to_dict() for c in self.queue],
            'preparing_orders': [o.to_dict() for o in self.preparing_orders],
            'ready_orders': [o.to_dict() for o in self.ready_orders],
            'selected_product': self.selected_product,
            'game_over': self.game_over
        }

class Customer:
    def __init__(self, customer_id, name, avatar, order, max_wait_time, spawn_time):
        self.id = customer_id
        self.name = name
        self.avatar = avatar
        self.order = order
        self.max_wait_time = max_wait_time
        self.spawn_time = spawn_time
        self.remaining_wait = max_wait_time
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'avatar': self.avatar,
            'order': self.order,
            'max_wait_time': self.max_wait_time,
            'remaining_wait': self.remaining_wait,
            'wait_percentage': (self.remaining_wait / self.max_wait_time) * 100
        }

class Order:
    def __init__(self, order_id, product_id, customer_id, customer_name, prep_time):
        self.id = order_id
        self.product_id = product_id
        self.product = PRODUCTS[product_id]
        self.customer_id = customer_id
        self.customer_name = customer_name
        self.prep_time = prep_time
        self.remaining_time = prep_time
        self.progress = 0
    
    def update(self, delta_time):
        self.remaining_time -= delta_time
        self.progress = ((self.prep_time - self.remaining_time) / self.prep_time) * 100
        return self.remaining_time <= 0
    
    def to_dict(self):
        return {
            'id': self.id,
            'product_id': self.product_id,
            'product': self.product,
            'customer_id': self.customer_id,
            'customer_name': self.customer_name,
            'prep_time': self.prep_time,
            'remaining_time': self.remaining_time,
            'progress': self.progress
        }

game_state = GameState()

def generate_customer(current_time):
    product_ids = list(PRODUCTS.keys())
    num_items = random.randint(1, 3)
    order = []
    for _ in range(num_items):
        order.append(random.choice(product_ids))
    
    base_wait = 25
    reputation_factor = (100 - game_state.reputation) / 100
    wait_variation = reputation_factor * 15
    max_wait = base_wait + random.uniform(-5, wait_variation)
    
    return Customer(
        customer_id=game_state.next_customer_id,
        name=random.choice(CUSTOMER_NAMES),
        avatar=random.choice(CUSTOMER_AVATARS),
        order=order,
        max_wait_time=max_wait,
        spawn_time=current_time
    )

def save_game_result(game_state):
    result = {
        'game_id': game_state.game_id,
        'timestamp': datetime.now().isoformat(),
        'income': game_state.income,
        'customers_served': game_state.customers_served,
        'customers_lost': game_state.customers_lost,
        'reputation': game_state.reputation,
        'game_duration': GAME_DURATION
    }
    with open(LAST_GAME_FILE, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

def load_last_game():
    if os.path.exists(LAST_GAME_FILE):
        with open(LAST_GAME_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/products', methods=['GET'])
def get_products():
    return jsonify(PRODUCTS)

@app.route('/api/stock', methods=['GET'])
def get_stock():
    return jsonify(game_state.stock)

@app.route('/api/game/state', methods=['GET'])
def get_game_state():
    return jsonify(game_state.to_dict())

@app.route('/api/game/start', methods=['POST'])
def start_game():
    game_state.reset()
    game_state.is_playing = True
    game_state.start_time = datetime.now()
    return jsonify({'success': True, 'message': '游戏开始！'})

@app.route('/api/game/end', methods=['POST'])
def end_game():
    game_state.is_playing = False
    game_state.game_over = True
    save_game_result(game_state)
    return jsonify({'success': True, 'result': {
        'income': game_state.income,
        'customers_served': game_state.customers_served,
        'customers_lost': game_state.customers_lost,
        'reputation': game_state.reputation
    }})

@app.route('/api/game/last', methods=['GET'])
def get_last_game():
    last_game = load_last_game()
    return jsonify(last_game if last_game else {'exists': False})

@app.route('/api/product/select', methods=['POST'])
def select_product():
    data = request.json
    product_id = data.get('product_id')
    if product_id in PRODUCTS:
        game_state.selected_product = product_id
        return jsonify({'success': True, 'selected': product_id})
    return jsonify({'success': False, 'message': '无效的商品'})

@app.route('/api/order/prepare', methods=['POST'])
def prepare_order():
    data = request.json
    product_id = data.get('product_id')
    customer_id = data.get('customer_id')
    
    if not game_state.is_playing:
        return jsonify({'success': False, 'message': '游戏未开始'})
    
    if product_id not in PRODUCTS:
        return jsonify({'success': False, 'message': '无效的商品'})
    
    if game_state.stock.get(product_id, 0) <= 0:
        return jsonify({'success': False, 'message': f'{PRODUCTS[product_id]["name"]} 库存不足！'})
    
    customer = next((c for c in game_state.queue if c.id == customer_id), None)
    if not customer:
        return jsonify({'success': False, 'message': '顾客不在队列中'})
    
    if product_id not in customer.order:
        return jsonify({'success': False, 'message': '该顾客没有点这个商品'})
    
    game_state.stock[product_id] -= 1
    
    order = Order(
        order_id=len(game_state.preparing_orders) + len(game_state.ready_orders) + 1,
        product_id=product_id,
        customer_id=customer_id,
        customer_name=customer.name,
        prep_time=PRODUCTS[product_id]['cook_time']
    )
    game_state.preparing_orders.append(order)
    
    return jsonify({
        'success': True,
        'message': f'开始制作 {PRODUCTS[product_id]["name"]}',
        'order': order.to_dict()
    })

@app.route('/api/order/deliver', methods=['POST'])
def deliver_order():
    data = request.json
    order_id = data.get('order_id')
    customer_id = data.get('customer_id')
    
    if not game_state.is_playing:
        return jsonify({'success': False, 'message': '游戏未开始'})
    
    ready_order = next((o for o in game_state.ready_orders if o.id == order_id), None)
    if not ready_order:
        return jsonify({'success': False, 'message': '该订单未准备好或已交付'})
    
    customer = next((c for c in game_state.queue if c.id == customer_id), None)
    if not customer:
        game_state.reputation = max(0, game_state.reputation - 5)
        if ready_order in game_state.ready_orders:
            game_state.ready_orders.remove(ready_order)
        return jsonify({
            'success': False, 
            'message': f'{ready_order.customer_name} 已经离开了，口碑下降！', 
            'reputation_change': -5,
            'current_state': game_state.to_dict()
        })
    
    if ready_order.product_id not in customer.order:
        game_state.reputation = max(0, game_state.reputation - 3)
        return jsonify({
            'success': False, 
            'message': f'{customer.name} 没有点 {ready_order.product["name"]}！交错订单，口碑下降。', 
            'reputation_change': -3,
            'current_state': game_state.to_dict()
        })
    
    if ready_order.customer_id != customer_id:
        game_state.reputation = max(0, game_state.reputation - 3)
        return jsonify({
            'success': False, 
            'message': f'这份 {ready_order.product["name"]} 是给 {ready_order.customer_name} 的，不是 {customer.name} 的！交错订单，口碑下降。', 
            'reputation_change': -3,
            'current_state': game_state.to_dict()
        })
    
    customer.order.remove(ready_order.product_id)
    game_state.income += ready_order.product['price']
    game_state.reputation = min(100, game_state.reputation + 2)
    
    if ready_order in game_state.ready_orders:
        game_state.ready_orders.remove(ready_order)
    
    if len(customer.order) == 0:
        if customer in game_state.queue:
            game_state.queue.remove(customer)
        game_state.customers_served += 1
        return jsonify({
            'success': True,
            'message': f'{customer.name} 满意地离开了！收入 +{ready_order.product["price"]}',
            'income': game_state.income,
            'reputation': game_state.reputation,
            'reputation_change': 2,
            'customers_served': game_state.customers_served,
            'customer_served': True,
            'current_state': game_state.to_dict()
        })
    
    return jsonify({
        'success': True,
        'message': f'{customer.name} 收到了 {ready_order.product["name"]}，收入 +{ready_order.product["price"]}',
        'income': game_state.income,
        'reputation': game_state.reputation,
        'reputation_change': 2,
        'customer_served': False,
        'current_state': game_state.to_dict()
    })

@app.route('/api/game/update', methods=['POST'])
def update_game():
    data = request.json
    delta_time = data.get('delta_time', 1)
    
    if not game_state.is_playing:
        return jsonify({'success': False, 'message': '游戏未开始'})
    
    game_state.time_left -= delta_time
    if game_state.time_left <= 0:
        game_state.time_left = 0
        game_state.is_playing = False
        game_state.game_over = True
        save_game_result(game_state)
        return jsonify({
            'success': True,
            'game_over': True,
            'result': {
                'income': game_state.income,
                'customers_served': game_state.customers_served,
                'customers_lost': game_state.customers_lost,
                'reputation': game_state.reputation
            }
        })
    
    spawn_interval = max(3, 8 - (game_state.reputation / 25))
    game_state.last_customer_spawn += delta_time
    if game_state.last_customer_spawn >= spawn_interval and len(game_state.queue) < 6:
        current_game_time = GAME_DURATION - game_state.time_left
        new_customer = generate_customer(current_game_time)
        game_state.queue.append(new_customer)
        game_state.next_customer_id += 1
        game_state.last_customer_spawn = 0
    
    for customer in game_state.queue:
        customer.remaining_wait -= delta_time
    
    customers_to_remove = []
    for customer in game_state.queue:
        if customer.remaining_wait <= 0:
            customers_to_remove.append(customer)
            game_state.customers_lost += 1
            game_state.reputation = max(0, game_state.reputation - 8)
    
    for customer in customers_to_remove:
        game_state.queue.remove(customer)
    
    orders_to_move = []
    for order in game_state.preparing_orders:
        is_ready = order.update(delta_time)
        if is_ready:
            orders_to_move.append(order)
    
    for order in orders_to_move:
        game_state.preparing_orders.remove(order)
        game_state.ready_orders.append(order)
    
    return jsonify({
        'success': True,
        'game_over': False,
        'state': game_state.to_dict(),
        'customers_lost': len(customers_to_remove),
        'orders_ready': len(orders_to_move)
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
