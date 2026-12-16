package com.vanguard.sms.controller;

import com.vanguard.sms.entity.Role;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.Arrays;

@Controller
public class PortalController {

    @GetMapping({"/", "/portals"})
    public String selectPortal(Model model) {
        model.addAttribute("roles", Arrays.asList(Role.values()));
        return "portals/select";
    }

    @GetMapping("/portal/{role}/login")
    public String portalLogin(@PathVariable("role") String role, Model model) {
        Role portalRole = Role.valueOf(role.toUpperCase());
        model.addAttribute("portalRole", portalRole);
        return "portals/login";
    }
}
