# Copyright 2011-2012 Nicolas Bessi (Camptocamp SA)
# License AGPL-3.0 or later (http://www.gnu.org/licenses/agpl.html).
from odoo import models, fields, api
from odoo.addons.base_geoengine import fields as geo_fields


class CampingSite(models.Model):
    _inherit = 'camping.site'

    # Emprise / contour officiel du site physique. Sert de fond sur la carte
    # publique. Les places/parcs des exploitations enfants viennent par-dessus.
    x_default_geom = geo_fields.GeoMultiPolygon(
        "Emprise du site", srid=2056,
    )

    equipment_ids = fields.One2many(
        "camping.site.equipment", "site_id", string="Équipements",
    )


class Camping(models.Model):
    _inherit = 'camping'

    # the_point = geo_fields.GeoPoint('Adresse Coordinate')
    x_the_point = geo_fields.GeoPoint(string="Adresse Coordinate", srid=2056)
    # default_geom = geo_fields.GeoMultiPolygon('Default geom')
    x_default_geom = geo_fields.GeoMultiPolygon('Default geom', srid=2056)

    def _get_camping_map_context(self):
        self.ensure_one()
        ctx = dict(self.env.context)
        ctx['default_camping_id'] = self.id
        if self.x_the_point:
            try:
                import json
                geojson = json.loads(self.x_the_point) if isinstance(self.x_the_point, str) else self.x_the_point
                if geojson and geojson.get('coordinates'):
                    coords = geojson['coordinates']
                    ctx['default_camping_lon'] = coords[0]
                    ctx['default_camping_lat'] = coords[1]
            except Exception:
                pass
        return ctx

    def show_places_map(self):
        ctx = self._get_camping_map_context()
        return {
            'name': 'Camping Places Map',
            'view_mode': 'geoengine,form',
            'res_model': 'camping.place',
            'view_id': False,
            'type': 'ir.actions.act_window',
            'target': 'self',
            'nodestroy': True,
            'domain': [['camping_id', '=', self.id]],
            'context': ctx,
        }

    def show_parcs_map(self):
        ctx = self._get_camping_map_context()
        return {
            'name': 'Parking Places Map',
            'view_mode': 'geoengine,form',
            'res_model': 'camping.parc',
            'view_id': False,
            'type': 'ir.actions.act_window',
            'target': 'self',
            'nodestroy': True,
            'domain': [['camping_id', '=', self.id]],
            'context': ctx,
        }


class Place(models.Model):
    _inherit = 'camping.place'

    #the_geom = geo_fields.GeoMultiPolygon('Place shape')
    x_the_geom = geo_fields.GeoMultiPolygon('Place shape', srid=2056)

    @api.onchange('camping_id')
    def on_change_camping(self):
        if not self.x_the_geom:
            self.x_the_geom = self.camping_id.x_default_geom

class Parc(models.Model):
    _inherit = 'camping.parc'
    _rec_name = 'parc_num'

    x_the_geom = geo_fields.GeoMultiPolygon('Parc shape', srid=2056)

    @api.onchange('camping_id')
    def on_change_camping(self):
        if not self.x_the_geom:
            self.x_the_geom = self.camping_id.x_default_geom
