# Copyright 2011-2012 Nicolas Bessi (Camptocamp SA)
# License AGPL-3.0 or later (http://www.gnu.org/licenses/agpl.html).
{
 'name': 'Geospatial support of camping',
 'description': """
Extension GeoEngine pour la suite Camping.

Fonctionnalités principales :
- ajout des géométries sur les entités camping/parcelles/places de parc ;
- affichage cartographique dans l'interface backend ;
- base technique pour les usages plan, contrôle visuel et analyses spatiales.

Ce module dépend de `base_geoengine` et reste optionnel dans une stratégie
de migration progressive vers Odoo 19.
 """,
 'version': '19.0.1.2.0',
 'author': 'Caravanes Treyvaud S.A.',
 'category': 'GeoBI',
 'license': 'AGPL-3',
 'depends': [
     'base',
     'base_geoengine',
     'geoengine_swisstopo',
     'camping',
 ],
 'data': [
     'security/ir.model.access.csv',
     'views/geo_camping.xml',
     'views/camping_site_equipment_view.xml',
 ],
 'assets': {
     'web.assets_backend': [
         'base_geoengine_camping/static/src/js/**/*',
     ],
 },
 'external_dependencies': {'python': ['geojson']},
 'installable': True,
 'application': True,
}
