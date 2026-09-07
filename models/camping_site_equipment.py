# Copyright 2026 Caravanes Treyvaud S.A.
# License AGPL-3.0 or later (http://www.gnu.org/licenses/agpl.html).
from odoo import api, fields, models
from odoo.addons.base_geoengine import fields as geo_fields


# (key, label, fa_icon_class, fa_unicode_codepoint, color_hex)
#
# Codepoints are taken from FontAwesome 4.7 (the version Odoo 19 ships).
# `chr(0xXXXX)` keeps them readable and easy to edit.
EQUIPMENT_DEFS = (
    ("reception",         "Réception",              "fa-info-circle",       chr(0xf05a), "#1976d2"),
    ("wc",                "WC",                     "fa-male",              chr(0xf183), "#5d4037"),
    ("shower",            "Douche",                 "fa-shower",            chr(0xf2cc), "#0288d1"),
    ("fire_extinguisher", "Extincteur",             "fa-fire-extinguisher", chr(0xf134), "#c62828"),
    ("gathering_point",   "Point de rassemblement", "fa-users",             chr(0xf0c0), "#fbc02d"),
    ("waste",             "Déchèterie",             "fa-trash",             chr(0xf1f8), "#388e3c"),
    ("parking",           "Parking",                "fa-car",               chr(0xf1b9), "#455a64"),
    ("playground",        "Aire de jeux",           "fa-child",             chr(0xf1ae), "#ec407a"),
    ("restaurant",        "Restauration",           "fa-cutlery",           chr(0xf0f5), "#8d6e63"),
    ("water_point",       "Point d'eau",            "fa-tint",              chr(0xf043), "#00acc1"),
    ("first_aid",         "Premiers secours",       "fa-medkit",            chr(0xf0fa), "#d32f2f"),
    ("other",             "Autre",                  "fa-map-marker",        chr(0xf041), "#616161"),
)

EQUIPMENT_TYPES = [(d[0], d[1]) for d in EQUIPMENT_DEFS]
EQUIPMENT_INFO = {
    d[0]: {"label": d[1], "fa_class": d[2], "unicode": d[3], "color": d[4]}
    for d in EQUIPMENT_DEFS
}


class CampingSiteEquipment(models.Model):
    """A localizable equipment item on a camping site.

    Each record is a point on the map with a typed category (reception,
    WC, fire extinguisher, …) and an optional free-text label. Used both
    on the backend geoengine view and on the public website map.
    """
    _name = "camping.site.equipment"
    _description = "Équipement de site (à localiser sur le plan)"
    _order = "site_id, equipment_type, sequence, name"

    site_id = fields.Many2one(
        "camping.site",
        string="Site",
        required=True,
        ondelete="cascade",
        index=True,
    )
    equipment_type = fields.Selection(
        EQUIPMENT_TYPES,
        string="Type",
        required=True,
        default="other",
    )
    name = fields.Char(string="Libellé")
    note = fields.Text()
    active = fields.Boolean(default=True)
    sequence = fields.Integer(default=10)

    x_the_point = geo_fields.GeoPoint(string="Position", srid=2056)

    fa_icon = fields.Char(
        string="Classe FontAwesome",
        compute="_compute_icon_fields",
        store=False,
    )
    fa_unicode = fields.Char(
        string="Codepoint",
        compute="_compute_icon_fields",
        store=False,
    )
    color = fields.Char(
        string="Couleur",
        compute="_compute_icon_fields",
        store=False,
    )

    @api.depends("equipment_type")
    def _compute_icon_fields(self):
        for rec in self:
            info = EQUIPMENT_INFO.get(rec.equipment_type, EQUIPMENT_INFO["other"])
            rec.fa_icon = info["fa_class"]
            rec.fa_unicode = info["unicode"]
            rec.color = info["color"]

    @api.depends("equipment_type", "name", "site_id")
    def _compute_display_name(self):
        type_labels = dict(self._fields["equipment_type"].selection)
        for rec in self:
            type_label = type_labels.get(rec.equipment_type, rec.equipment_type or "")
            if rec.name:
                rec.display_name = "%s — %s" % (type_label, rec.name)
            else:
                rec.display_name = type_label
