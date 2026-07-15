import { BaseSeeder } from '@adonisjs/lucid/seeders'
import Product from '#models/product'

const CATEGORIES = ['electronics', 'kitchen', 'toys'] as const
const NAMES = [
  'Keyboard', 'Kettle', 'Kite', 'Monitor', 'Blender', 'Puzzle', 'Webcam', 'Toaster',
  'Robot kit', 'Headphones', 'Grinder', 'Board game', 'Microphone', 'Air fryer', 'Yo-yo',
  'Speaker', 'Whisk', 'Model train', 'Charger', 'Skillet', 'Building blocks', 'Router',
  'Peeler', 'Drone', 'Mouse',
]

export default class extends BaseSeeder {
  async run() {
    await Product.updateOrCreateMany(
      'name',
      NAMES.map((name, index) => ({
        name,
        description: `A very fine ${name.toLowerCase()}.`,
        category: CATEGORIES[index % CATEGORIES.length],
      }))
    )
  }
}
